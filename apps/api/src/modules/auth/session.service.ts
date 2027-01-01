
import { Types } from "mongoose";

import {
  digest,
  limits,
  randomToken,
  validToken,
} from "./auth.tokens.js";

import { objectId } from "./auth.validation.js";
import { Session } from "./credential.model.js";
import { disposableGuard } from "./disposable.js";
import { User } from "./identity.model.js";

import {
  developmentMfaPolicy,
  productionMfaPolicy,
} from "./mfa.policy.js";

import {
  atomic,
  eligibleAccount,
  findSession,
  live,
  lockAccount,
  revokeRecords,
  securityEvent,
} from "./session.repository.js";

import type { ClientSession } from "mongoose";

type StoredSession = InstanceType<typeof Session>;

type SessionMode =
  | "disposable"
  | "development"
  | "production";

type ValidationOptions = {
  refresh?: boolean;
};

function publicSession(record: StoredSession) {
  return {
    id: String(record._id),
    createdAt: record.createdAt,
    lastActivityAt: record.lastActivityAt,
    idleExpiresAt: record.idleExpiresAt,
    absoluteExpiresAt: record.absoluteExpiresAt,
  };
}

type Revocation =
  | "current"
  | "others"
  | "all"
  | { ownedId: string };

function createSessions(
  guard: () => void,
  mode: SessionMode,
) {
  async function issue(
    userId: Types.ObjectId,
    requestId: string,
    assurance: "synthetic-mfa",
  ) {
    guard();

    if (
      mode !== "disposable" ||
      assurance !== "synthetic-mfa"
    ) {
      throw new Error("Missing assurance");
    }

    return atomic(async (transaction) => {
      guard();

      await lockAccount(
        userId,
        transaction,
      );

      const account = await User.findOne({
        _id: userId,
        ...eligibleAccount(),
        email: /@example\.test$/,
        roleIds: { $size: 0 },
      })
        .select("+credentialVersion")
        .session(transaction);

      if (!account) {
        throw new Error("Ineligible account");
      }

      const now = new Date();

      const count = await Session.countDocuments({
        ...live(now),
        userId,
        credentialVersion:
          account.credentialVersion,
        assurance: "synthetic-mfa",
      }).session(transaction);

      if (count >= limits.sessions) {
        throw new Error("Session limit");
      }

      const token = randomToken();

      const record = await new Session({
        userId,
        tokenHash: digest(token),
        createdAt: now,
        lastActivityAt: now,

        idleExpiresAt: new Date(
          now.getTime() + limits.idle,
        ),

        absoluteExpiresAt: new Date(
          now.getTime() + limits.absolute,
        ),

        credentialVersion:
          account.credentialVersion,

        assurance,
      }).save({
        session: transaction,
      });

      await securityEvent(
        userId,
        "session_issue",
        requestId,
        transaction,
      );

      return {
        token,
        session: publicSession(record),
      };
    });
  }

  async function withCurrent<T>(
    token: string,
    write: boolean,
    work: (
      record: StoredSession,
      transaction: ClientSession,
    ) => Promise<T>,
  ) {
    if (!validToken(token)) {
      return null;
    }

    guard();

    return atomic(async (transaction) => {
      guard();

      const tokenHash = digest(token);

      let record = await findSession(
        tokenHash,
        new Date(),
        transaction,
      );

      if (!record) {
        return null;
      }

      if (
        mode !== "disposable" &&
        record.assurance === "synthetic-mfa"
      ) {
        return null;
      }

      if (write) {
        await lockAccount(
          record.userId,
          transaction,
        );

        record = await findSession(
          tokenHash,
          new Date(),
          transaction,
        );

        if (!record) {
          return null;
        }

        if (
          mode !== "disposable" &&
          record.assurance === "synthetic-mfa"
        ) {
          return null;
        }
      }

      if (
        Math.min(
          record.idleExpiresAt.getTime(),
          record.absoluteExpiresAt.getTime(),
        ) <= Date.now()
      ) {
        return null;
      }

      return work(
        record,
        transaction,
      );
    });
  }

  function validate(
    token: string,
    options: ValidationOptions = {},
  ) {
    const refresh =
      options.refresh ?? mode !== "production";

    return withCurrent(
      token,
      false,
      async (record, transaction) => {
        const now = Date.now();

        if (
          refresh &&
          now - record.lastActivityAt.getTime() >=
            limits.refresh
        ) {
          await lockAccount(
            record.userId,
            transaction,
          );

          const current = await findSession(
            digest(token),
            new Date(),
            transaction,
          );

          if (!current) {
            return null;
          }

          const refreshedAt = Date.now();

          if (
            Math.min(
              current.idleExpiresAt.getTime(),
              current.absoluteExpiresAt.getTime(),
            ) <= refreshedAt
          ) {
            return null;
          }

          if (
            refreshedAt -
              current.lastActivityAt.getTime() >=
            limits.refresh
          ) {
            current.lastActivityAt =
              new Date(refreshedAt);

            current.idleExpiresAt =
              new Date(
                Math.min(
                  refreshedAt + limits.idle,
                  current.absoluteExpiresAt.getTime(),
                ),
              );

            await current.save({
              session: transaction,
            });
          }

          return publicSession(current);
        }

        return publicSession(record);
      },
    );
  }

  function rotate(
    token: string,
    requestId: string,
  ) {
    return withCurrent(
      token,
      true,
      async (record, transaction) => {
        const replacement = randomToken();

        record.tokenHash =
          digest(replacement);

        await record.save({
          session: transaction,
        });

        await securityEvent(
          record.userId,
          "session_rotate",
          requestId,
          transaction,
        );

        return {
          token: replacement,
          session: publicSession(record),
        };
      },
    );
  }

  function list(token: string) {
    return withCurrent(
      token,
      false,
      async (record, transaction) => {
        const records = await Session.find({
          ...live(new Date()),

          userId: record.userId,

          credentialVersion:
            record.credentialVersion,

          assurance:
            mode === "production"
              ? { $in: ["totp", "recovery"] }
              : record.assurance,
        }).session(transaction);

        return records.map(publicSession);
      },
    );
  }

  function revoke(
    token: string,
    scope: Revocation,
    requestId: string,
  ) {
    return withCurrent(
      token,
      true,
      async (record, transaction) => {
        let selection: {
          only?: Types.ObjectId;
          except?: Types.ObjectId;
        } = {};

        let action = "logout_all";

        if (typeof scope === "object") {
          selection = {
            only: new Types.ObjectId(
              objectId.parse(scope.ownedId),
            ),
          };

          action = "revoke_owned";
        } else if (scope === "current") {
          selection = {
            only: record._id,
          };

          action = "logout";
        } else if (scope === "others") {
          selection = {
            except: record._id,
          };

          action = "logout_others";
        } else if (scope !== "all") {
          throw new Error("Invalid scope");
        }

        const count = await revokeRecords(
          record.userId,
          new Date(),
          transaction,
          selection,
        );

        if (count) {
          await securityEvent(
            record.userId,
            action,
            requestId,
            transaction,
          );
        }

        return count;
      },
    );
  }

  // Internal account lifecycle hook.
  // No administrative HTTP caller.
  async function invalidate(
    userId: Types.ObjectId,
    reason:
      | "suspension"
      | "compromise"
      | "password_change",
    requestId: string,
  ) {
    guard();

    if (mode !== "disposable") {
      throw new Error(
        "Account lifecycle hook unavailable",
      );
    }

    return atomic(async (transaction) => {
      guard();

      await lockAccount(
        userId,
        transaction,
      );

      const count = await revokeRecords(
        userId,
        new Date(),
        transaction,
      );

      await securityEvent(
        userId,
        reason,
        requestId,
        transaction,
      );

      return count;
    });
  }

  return {
    issue,
    validate,
    rotate,
    list,
    revoke,
    invalidate,
  };
}

export function disposableSessions(
  replica: string,
  owned: () => void,
) {
  return createSessions(
    disposableGuard(replica, owned),
    "disposable",
  );
}

export function developmentSessions() {
  const policy = developmentMfaPolicy();

  const {
    validate,
    list,
    revoke,
  } = createSessions(
    policy.guard,
    "development",
  );

  return {
    validate,
    list,
    revoke,
  };
}

export function productionSessions() {
  const policy = productionMfaPolicy();

  const {
    validate,
    list,
    revoke,
  } = createSessions(
    policy.guard,
    "production",
  );

  return {
    validate,
    list,
    revoke,
  };
}

export type SessionService =
  ReturnType<typeof disposableSessions>;
