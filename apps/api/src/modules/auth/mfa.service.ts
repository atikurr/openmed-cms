
import { createHash, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { lookupCredential } from "./auth.repository.js";
import { dummyHash, loginInput } from "./auth.service.js";
import { digest, limits, randomToken, validToken } from "./auth.tokens.js";
import { objectId } from "./auth.validation.js";
import { principal, resolveRoles } from "./authorization.js";
import { MfaCredential, Session } from "./credential.model.js";
import { AuditLog, LoginHistory } from "./history.model.js";
import { User } from "./identity.model.js";
import { recoverySet, useRecovery } from "./mfa.crypto.js";
import {
  developmentMfaPolicy,
  disposableMfaPolicy,
  productionMfaPolicy,
} from "./mfa.policy.js";
import { supportedHash, verifyPassword } from "./password.js";
import {
  atomic,
  live,
  lockAccount,
  revokeRecords,
  securityEvent,
} from "./session.repository.js";

import type { ClientSession, Types } from "mongoose";
import type { mfaVault } from "./mfa.crypto.js";
import type { MfaAccessPolicy } from "./mfa.policy.js";

type Factor = InstanceType<typeof MfaCredential>;
type Vault = ReturnType<typeof mfaVault>;

const fields =
  "+encryptedTotp +recoveryCodes +lastStep +challengeHash +challengeExpiresAt +attempts";

const methods = z.enum(["enroll", "totp", "recovery"]);

const challengeInput = z.strictObject({
  id: objectId,
  proof: z.string().refine(validToken),
  code: z.string().max(64),
});

function binding(
  proof: string,
  browser: string,
  version: number,
) {
  return createHash("sha256")
    .update([proof, browser, version].join(":"))
    .digest("hex");
}

async function history(
  transaction: ClientSession,
  requestId: string,
  userId?: Types.ObjectId,
  success = false,
) {
  const entry = await new LoginHistory({
    userId,
    requestId,
    outcome: success ? "success" : "failure",
    failureCategory: success ? undefined : "credentials",
  }).save({ session: transaction });

  await new AuditLog({
    requestId,
    actorId: success ? userId : undefined,
    action: "login_history.login",
    resourceType: "login_history",
    resourceId: entry._id,
    outcome: success ? "success" : "denied",
  }).save({ session: transaction });
}

async function establish(
  userId: Types.ObjectId,
  version: number,
  assurance: "totp" | "recovery",
  transaction: ClientSession,
  requestId: string,
) {
  const now = new Date();

  const count = await Session.countDocuments({
    userId,
    credentialVersion: version,
    ...live(now),
  }).session(transaction);

  if (count >= limits.sessions) {
    throw new Error("Session limit");
  }

  const token = randomToken();

  const session = await new Session({
    userId,
    credentialVersion: version,
    assurance,
    tokenHash: digest(token),
    createdAt: now,
    lastActivityAt: now,
    idleExpiresAt: new Date(now.getTime() + limits.idle),
    absoluteExpiresAt: new Date(now.getTime() + limits.absolute),
  }).save({ session: transaction });

  await history(transaction, requestId, userId, true);

  await securityEvent(
    userId,
    "session_issue",
    requestId,
    transaction,
  );

  return {
    token,
    idleExpiresAt: session.idleExpiresAt,
    absoluteExpiresAt: session.absoluteExpiresAt,
  };
}

function acceptStep(
  vault: Vault,
  factor: Factor,
  code: string,
) {
  const step = vault.check(
    String(factor.userId),
    factor.encryptedTotp,
    code,
    Date.now(),
  );

  if (
    step === null ||
    step <= (factor.lastStep ?? -1)
  ) {
    return false;
  }

  factor.lastStep = step;

  return true;
}

function invalidate(factor: Factor) {
  factor.challengeHash = undefined;
  factor.challengeExpiresAt = undefined;
  factor.attempts = 0;
}

function createMfa(
  policy: MfaAccessPolicy,
  vault: Vault,
) {
  const guard = policy.guard;
  const isProduction = policy.mode === "production";

  async function begin(
    input: unknown,
    browser: string,
    requestId: string,
  ) {
    guard();

    const parsed = loginInput.safeParse(input);

    if (
      !parsed.success ||
      !validToken(browser)
    ) {
      return null;
    }

    const fallback = await dummyHash();

    const candidate = policy.allowsEmail(parsed.data.email)
      ? await lookupCredential(parsed.data.email)
      : null;

    const usable =
      candidate && supportedHash(candidate.hash);

    const match = await verifyPassword(
      usable ? candidate.hash : fallback,
      parsed.data.password,
    );

    return atomic(async (transaction) => {
      guard();

      if (
        !match ||
        !usable ||
        !candidate.active
      ) {
        await history(
          transaction,
          requestId,
          candidate?.id,
        );

        return null;
      }

      await lockAccount(
        candidate.id,
        transaction,
      );

      const user = await User.findOne({
        ...policy.accountFilter(),
        _id: candidate.id,
        email: parsed.data.email,
        credentialVersion: candidate.version,
        passwordHash: candidate.hash,
      }).session(transaction);

      if (
        !user ||
        !policy.allowsEmail(user.email) ||
        !(await resolveRoles(
          user.roleIds,
          transaction,
        ))
      ) {
        return null;
      }

      let factor = await MfaCredential.findOne({
        userId: user._id,
      })
        .select(fields)
        .session(transaction);

      // Production accounts must complete secure
      // operator-controlled MFA enrollment first.
      if (
        isProduction &&
        (
          !factor ||
          factor.state !== "verified" ||
          !factor.verifiedAt
        )
      ) {
        await history(
          transaction,
          requestId,
          user._id,
        );

        return null;
      }

      // Do not reset an exhausted production challenge
      // before its original expiration.
      if (
        isProduction &&
        factor &&
        (factor.attempts ?? 0) >= 5 &&
        factor.challengeExpiresAt &&
        factor.challengeExpiresAt.getTime() > Date.now()
      ) {
        await history(
          transaction,
          requestId,
          user._id,
        );

        return null;
      }

      let secret: string | undefined;

      if (!factor || factor.state === "pending") {
        if (isProduction) {
          return null;
        }

        const enrollment = vault.enroll(
          String(user._id),
        );

        secret = enrollment.secret;

        factor ??= new MfaCredential({
          userId: user._id,
        });

        factor.set(
          "encryptedTotp",
          enrollment.encrypted,
        );
      }

      const proof = randomToken();
      const now = Date.now();

      // Preserve the attempt budget and expiration
      // when replacing an unexpired production challenge.
      const preserveBudget =
        isProduction &&
        factor.challengeExpiresAt !== undefined &&
        factor.challengeExpiresAt !== null &&
        factor.challengeExpiresAt.getTime() > now;

      factor.challengeHash = binding(
        proof,
        browser,
        candidate.version,
      );

      if (!preserveBudget) {
        factor.challengeExpiresAt = new Date(
          now + 180000,
        );

        factor.attempts = 0;
      }

      await factor.save({
        session: transaction,
      });

      await securityEvent(
        user._id,
        secret
          ? "enrollment_started"
          : "challenge_started",
        requestId,
        transaction,
      );

      return {
        id: String(factor._id),
        proof,
        secret: isProduction
          ? undefined
          : secret,
      };
    });
  }

  async function finish(
    input: unknown,
    browser: string,
    method: "enroll" | "totp" | "recovery",
    requestId: string,
  ) {
    guard();

    // Public login cannot enroll production MFA.
    if (
      isProduction &&
      method === "enroll"
    ) {
      return null;
    }

    const parsed = challengeInput.safeParse(input);

    if (
      !parsed.success ||
      !validToken(browser) ||
      !methods.safeParse(method).success
    ) {
      return null;
    }

    const { id, proof, code } = parsed.data;

    return atomic(async (transaction) => {
      guard();

      const factor = await MfaCredential.findOne({
        _id: id,
        challengeExpiresAt: {
          $gt: new Date(),
        },
        attempts: {
          $lt: 5,
        },
      })
        .select(fields)
        .session(transaction);

      if (
        !factor ||
        !factor.challengeExpiresAt ||
        factor.challengeExpiresAt.getTime() <= Date.now() ||
        !["pending", "verified"].includes(factor.state) ||
        factor.attempts === undefined ||
        factor.attempts === null ||
        factor.attempts >= 5
      ) {
        return null;
      }

      if (
        isProduction &&
        (
          factor.state !== "verified" ||
          !factor.verifiedAt
        )
      ) {
        return null;
      }

      const user = await User.findOne({
        ...policy.accountFilter(),
        _id: factor.userId,
      })
        .select("+credentialVersion")
        .session(transaction);

      if (
        !user ||
        !factor.challengeHash ||
        !/^[a-f0-9]{64}$/.test(factor.challengeHash) ||
        !timingSafeEqual(
          Buffer.from(
            binding(
              proof,
              browser,
              user.credentialVersion,
            ),
          ),
          Buffer.from(factor.challengeHash),
        ) ||
        (factor.state === "pending") !==
          (method === "enroll") ||
        !(await resolveRoles(
          user.roleIds,
          transaction,
        ))
      ) {
        return null;
      }

      await lockAccount(
        user._id,
        transaction,
      );

      const valid =
        method === "recovery"
          ? await useRecovery(
              factor.recoveryCodes ?? [],
              code,
            )
          : acceptStep(
              vault,
              factor,
              code,
            );

      if (!valid) {
        factor.attempts =
          (factor.attempts ?? 0) + 1;

        await factor.save({
          session: transaction,
        });

        await history(
          transaction,
          requestId,
          user._id,
        );

        return null;
      }

      let codes: string[] | undefined;

      if (method === "enroll") {
        const generated = await recoverySet();

        factor.state = "verified";
        factor.verifiedAt = new Date();

        factor.set(
          "recoveryCodes",
          generated.records,
        );

        codes = generated.codes;

        await securityEvent(
          user._id,
          "mfa_enrolled",
          requestId,
          transaction,
        );
      }

      if (method === "recovery") {
        await revokeRecords(
          user._id,
          new Date(),
          transaction,
        );

        await securityEvent(
          user._id,
          "recovery_used",
          requestId,
          transaction,
        );
      }

      if (
        factor.challengeExpiresAt.getTime() <= Date.now()
      ) {
        throw new Error("Expired challenge");
      }

      invalidate(factor);

      await factor.save({
        session: transaction,
      });

      const issued = await establish(
        user._id,
        user.credentialVersion,
        method === "recovery"
          ? "recovery"
          : "totp",
        transaction,
        requestId,
      );

      return {
        issued,
        codes,
      };
    });
  }

  async function regenerate(
    token: string,
    code: string,
    requestId: string,
  ) {
    guard();

    return atomic(async (transaction) => {
      guard();

      const actor = await principal(
        token,
        transaction,
      );

      if (!actor?.recent) {
        return null;
      }

      const factor = await MfaCredential.findOne({
        userId: actor.id,
        state: "verified",
      })
        .select(fields)
        .session(transaction);

      if (
        !factor ||
        !acceptStep(vault, factor, code)
      ) {
        return null;
      }

      await lockAccount(
        factor.userId,
        transaction,
      );

      const generated = await recoverySet();

      invalidate(factor);

      factor.set(
        "recoveryCodes",
        generated.records,
      );

      await factor.save({
        session: transaction,
      });

      await revokeRecords(
        factor.userId,
        new Date(),
        transaction,
      );

      await securityEvent(
        factor.userId,
        "recovery_regenerated",
        requestId,
        transaction,
      );

      return generated.codes;
    });
  }

  return {
    begin,
    finish,
    regenerate,
  };
}

export function disposableMfa(
  replica: string,
  owned: () => void,
  vault: Vault,
) {
  return createMfa(
    disposableMfaPolicy(replica, owned),
    vault,
  );
}

export function developmentMfa(vault: Vault) {
  return createMfa(
    developmentMfaPolicy(),
    vault,
  );
}

export function productionMfa(vault: Vault) {
  return createMfa(
    productionMfaPolicy(),
    vault,
  );
}
