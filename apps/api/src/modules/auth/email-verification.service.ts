
import { randomUUID } from "node:crypto";

import { productionDatabaseGuard } from "../../config/production-database.guard.js";

import { productionEmailDelivery } from "../email/email.service.js";
import { verificationEmail } from "../email/email.templates.js";

import {
  digest,
  randomToken,
  validToken,
} from "./auth.tokens.js";

import { EmailVerification } from "./email-verification.model.js";
import { User } from "./identity.model.js";
import { productionAuthConfig } from "./production.config.js";

import {
  atomic,
  lockAccount,
} from "./session.repository.js";

import type {
  ClientSession,
  Types,
} from "mongoose";

const verificationLifetime = 15 * 60_000;
const resendInterval = 60_000;

function pending(now: Date) {
  return {
    consumedAt: null,
    revokedAt: null,
    createdAt: { $lte: now },
    expiresAt: { $gt: now },
  };
}

async function revokePending(
  userId: Types.ObjectId,
  now: Date,
  transaction: ClientSession,
): Promise<void> {
  const records = await EmailVerification.find({
    userId,
    ...pending(now),
  })
    .select("+tokenHash +credentialVersion")
    .session(transaction);

  for (const record of records) {
    record.revokedAt = now;

    await record.save({
      session: transaction,
    });
  }
}

export function productionEmailVerification() {
  const config = productionAuthConfig();
  const databaseGuard = productionDatabaseGuard();
  const delivery = productionEmailDelivery();

  function guard(): void {
    config.guard();
    databaseGuard();
  }

  async function request(
    userId: Types.ObjectId,
  ): Promise<void> {
    guard();

    const token = randomToken();
    const tokenHash = digest(token);
    const requestId = randomUUID();

    const issued = await atomic(
      async (transaction) => {
        guard();

        await lockAccount(
          userId,
          transaction,
        );

        const account = await User.findOne({
          _id: userId,
          status: "disabled",
          emailVerifiedAt: null,
          passwordChangedAt: {
            $type: "date",
          },
          "roleIds.0": {
            $exists: true,
          },
          email: {
            $not: /@example\.test$/i,
          },
        })
          .select("+credentialVersion")
          .session(transaction);

        if (
          !account ||
          !Number.isSafeInteger(
            account.credentialVersion,
          ) ||
          account.credentialVersion < 1
        ) {
          throw new Error(
            "Account unavailable for verification",
          );
        }

        const now = new Date();

        const recent =
          await EmailVerification.exists({
            userId,
            createdAt: {
              $gt: new Date(
                now.getTime() - resendInterval,
              ),
            },
          }).session(transaction);

        if (recent) {
          throw new Error(
            "Verification recently requested",
          );
        }

        await revokePending(
          userId,
          now,
          transaction,
        );

        await new EmailVerification({
          userId,
          email: account.email,
          tokenHash,
          credentialVersion:
            account.credentialVersion,
          createdAt: now,
          expiresAt: new Date(
            now.getTime() +
              verificationLifetime,
          ),
        }).save({
          session: transaction,
        });

        guard();

        return {
          recipient: account.email,
          displayName: account.displayName,
        };
      },
    );

    try {
      guard();

      await delivery.send(
        verificationEmail({
          recipient: issued.recipient,
          displayName: issued.displayName,
          token,
          requestId,
        }),
      );
    } catch {
      await atomic(async (transaction) => {
        guard();

        await lockAccount(
          userId,
          transaction,
        );

        const now = new Date();

        const record =
          await EmailVerification.findOne({
            userId,
            tokenHash,
            ...pending(now),
          })
            .select(
              "+tokenHash +credentialVersion",
            )
            .session(transaction);

        if (record) {
          record.revokedAt = now;

          await record.save({
            session: transaction,
          });
        }
      });

      throw new Error(
        "Verification email delivery unavailable",
      );
    }
  }

  async function consume(
    userId: Types.ObjectId,
    token: string,
    transaction: ClientSession,
  ): Promise<boolean> {
    guard();

    if (!validToken(token)) {
      return false;
    }

    if (!transaction.inTransaction()) {
      throw new Error(
        "Verification requires an active transaction",
      );
    }

    await lockAccount(
      userId,
      transaction,
    );

    const account = await User.findOne({
      _id: userId,
      status: "disabled",
      emailVerifiedAt: null,
      passwordChangedAt: {
        $type: "date",
      },
      "roleIds.0": {
        $exists: true,
      },
      email: {
        $not: /@example\.test$/i,
      },
    })
      .select("+credentialVersion")
      .session(transaction);

    if (
      !account ||
      !Number.isSafeInteger(
        account.credentialVersion,
      ) ||
      account.credentialVersion < 1
    ) {
      return false;
    }

    const now = new Date();

    const record =
      await EmailVerification.findOne({
        userId,
        email: account.email,
        tokenHash: digest(token),
        credentialVersion:
          account.credentialVersion,
        ...pending(now),
      })
        .select(
          "+tokenHash +credentialVersion",
        )
        .session(transaction);

    if (!record) {
      return false;
    }

    record.consumedAt = now;

    await record.save({
      session: transaction,
    });

    await revokePending(
      userId,
      now,
      transaction,
    );

    guard();

    return true;
  }

  guard();

  return Object.freeze({
    request,
    consume,
  });
}
