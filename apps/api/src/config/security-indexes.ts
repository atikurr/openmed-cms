
import { isDatabaseConnected } from "./database.js";
import { logger } from "./logger.js";

import {
  productionDatabaseGuard,
} from "./production-database.guard.js";

import {
  MfaCredential,
  PasswordReset,
  Session,
} from "../modules/auth/credential.model.js";

import {
  Permission,
  Role,
  User,
} from "../modules/auth/identity.model.js";

import {
  AuditLog,
  LoginHistory,
} from "../modules/auth/history.model.js";

import {
  EmailVerification,
} from "../modules/auth/email-verification.model.js";

import {
  CsrfToken,
} from "../modules/auth/csrf.model.js";

import {
  RateLimitCounter,
} from "../modules/rate-limit/rate-limit.model.js";

const securityModels = [
  Permission,
  Role,
  User,
  Session,
  MfaCredential,
  PasswordReset,
  EmailVerification,
  LoginHistory,
  AuditLog,
  CsrfToken,
  RateLimitCounter,
] as const;

export async function initializeSecurityIndexes(): Promise<void> {
  if (!isDatabaseConnected()) {
    throw new Error(
      "Database connection unavailable",
    );
  }

  const guard = productionDatabaseGuard();

  try {
    guard();

    for (const model of securityModels) {
      guard();

      await model.createCollection();

      guard();

      await model.createIndexes();

      guard();

      logger.info(
        {
          model: model.modelName,
        },
        "Security collection and indexes initialized",
      );
    }

    logger.info(
      {
        models: securityModels.length,
      },
      "Security database initialization completed",
    );
  } catch {
    const failure = new Error(
      "Security database initialization failed",
    );

    logger.error(
      { err: failure },
      "Security database initialization failed",
    );

    throw failure;
  }
}
