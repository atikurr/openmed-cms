
import { productionDatabaseGuard } from "../../config/production-database.guard.js";

import { MfaCredential } from "./credential.model.js";

import {
  mfaVault,
  recoverySet,
} from "./mfa.crypto.js";

import { productionAuthConfig } from "./production.config.js";

import type {
  ClientSession,
  Types,
} from "mongoose";

const enrollmentLifetime = 5 * 60_000;
const maximumAttempts = 5;

export function productionEnrollment() {
  const config = productionAuthConfig();
  const databaseGuard = productionDatabaseGuard();

  const vault = mfaVault(
    config.key,
    config.version,
  );

  function guard(): void {
    config.guard();
    databaseGuard();
  }

  function begin(userId: Types.ObjectId) {
    guard();

    const enrollment = vault.enroll(
      String(userId),
    );

    const expiresAt =
      Date.now() + enrollmentLifetime;

    let attempts = 0;
    let verifiedStep: number | null = null;
    let verified = false;

    function verify(code: string): boolean {
      guard();

      if (
        verified ||
        Date.now() >= expiresAt ||
        attempts >= maximumAttempts
      ) {
        return false;
      }

      attempts += 1;

      const step = vault.check(
        String(userId),
        enrollment.encrypted,
        code,
        Date.now(),
      );

      if (step === null) {
        return false;
      }

      verifiedStep = step;
      verified = true;

      return true;
    }

    async function prepare() {
      guard();

      if (
        !verified ||
        verifiedStep === null ||
        Date.now() >= expiresAt
      ) {
        throw new Error(
          "MFA enrollment not verified",
        );
      }

      const recovery = await recoverySet();

      const lastStep = verifiedStep;

      async function persist(
        transaction: ClientSession,
      ): Promise<void> {
        guard();

        if (!transaction.inTransaction()) {
          throw new Error(
            "MFA enrollment requires an active transaction",
          );
        }

        if (Date.now() >= expiresAt) {
          throw new Error(
            "MFA enrollment expired",
          );
        }

        const existing =
          await MfaCredential.exists({
            userId,
          }).session(transaction);

        if (existing) {
          throw new Error(
            "Existing MFA credential requires secure recovery",
          );
        }

        const factor = new MfaCredential({
          userId,

          state: "verified",

          encryptedTotp:
            enrollment.encrypted,

          verifiedAt: new Date(),

          lastStep,

          attempts: 0,

          recoveryCodes:
            recovery.records,
        });

        await factor.save({
          session: transaction,
        });

        guard();
      }

      return Object.freeze({
        persist,

        recoveryCodes: Object.freeze([
          ...recovery.codes,
        ]),
      });
    }

    return Object.freeze({
      secret: enrollment.secret,

      expiresAt,

      verify,

      prepare,

      remainingAttempts() {
        return Math.max(
          0,
          maximumAttempts - attempts,
        );
      },
    });
  }

  guard();

  return Object.freeze({
    begin,
  });
}
