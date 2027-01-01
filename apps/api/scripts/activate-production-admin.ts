
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

import mongoose from "mongoose";

import { env } from "../src/config/env.js";

import {
  connectDatabase,
  disconnectDatabase,
} from "../src/config/database.js";

import {
  productionDatabaseGuard,
} from "../src/config/production-database.guard.js";

import {
  email,
  systemRoles,
} from "../src/modules/auth/auth.validation.js";

import {
  resolveRoles,
} from "../src/modules/auth/authorization.js";

import {
  MfaCredential,
} from "../src/modules/auth/credential.model.js";

import {
  productionEmailVerification,
} from "../src/modules/auth/email-verification.service.js";

import {
  AuditLog,
} from "../src/modules/auth/history.model.js";

import {
  Role,
  User,
} from "../src/modules/auth/identity.model.js";

import {
  readExistingPassword,
  readVerificationToken,
  readTotpCode,
} from "../src/modules/auth/password-prompt.js";

import {
  supportedHash,
  verifyPassword,
} from "../src/modules/auth/password.js";

import {
  matrix,
} from "../src/modules/auth/permissions.js";

import {
  productionAuthConfig,
} from "../src/modules/auth/production.config.js";

import {
  productionEnrollment,
} from "../src/modules/auth/production-enrollment.js";

import {
  lockAccount,
  revokeRecords,
} from "../src/modules/auth/session.repository.js";

let stage = "Environment verification";

async function main(): Promise<void> {
  if (
    env.NODE_ENV !== "production" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OPENMED_DEV_AUTH_ENABLED === "true"
  ) {
    throw new Error("Invalid production environment");
  }

  if (
    !process.stdin.isTTY ||
    !process.stdout.isTTY
  ) {
    throw new Error("Interactive terminal required");
  }

  const config = productionAuthConfig();

  stage = "Database connection";

  await connectDatabase();

  const databaseGuard = productionDatabaseGuard();

  function guard(): void {
    config.guard();
    databaseGuard();
  }

  guard();

  const verification =
    productionEmailVerification();

  const enrollmentService =
    productionEnrollment();

  console.log("\n========================================");
  console.log("OPENMED PRODUCTION ADMIN ACTIVATION");
  console.log("========================================");
  console.log("Environment: production");
  console.log("Database:", env.MONGODB_DB_NAME);
  console.log("Database connection: VERIFIED");

  stage = "Account identification";

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const identity = await (async () => {
    try {
      const address = email.parse(
        await terminal.question("Email address: "),
      );

      if (
        address.toLowerCase().endsWith("@example.test")
      ) {
        throw new Error("Invalid production email");
      }

      const expected =
        `ACTIVATE PRODUCTION ADMIN ${env.MONGODB_DB_NAME}`;

      const confirmation =
        await terminal.question(
          `Type "${expected}" to continue: `,
        );

      return {
        address,
        confirmed: confirmation === expected,
      };
    } finally {
      terminal.close();
    }
  })();

  if (!identity.confirmed) {
    console.log("Activation cancelled.");
    return;
  }

  guard();

  stage = "Account verification";

  const rootRole = await Role.findOne({
    slug: "super-admin",
    name: systemRoles["super-admin"],
    isSystem: true,
    disabledAt: null,
    deletedAt: null,
  }).orFail();

  const candidate = await User.findOne({
    email: identity.address,
    status: "disabled",
    emailVerifiedAt: null,
    passwordChangedAt: {
      $type: "date",
    },
    roleIds: [rootRole._id],
  }).select("+passwordHash +credentialVersion");

  if (
    !candidate ||
    !supportedHash(candidate.passwordHash) ||
    !Number.isSafeInteger(
      candidate.credentialVersion,
    ) ||
    candidate.credentialVersion < 1 ||
    candidate.credentialVersion >= 2147483647
  ) {
    throw new Error(
      "Account unavailable for activation",
    );
  }

  if (
    await MfaCredential.exists({
      userId: candidate._id,
    })
  ) {
    throw new Error(
      "Existing MFA credential requires secure recovery",
    );
  }

  const requestId = randomUUID();

  stage = "Password verification";

  const password = await readExistingPassword();

  if (
    !(await verifyPassword(
      candidate.passwordHash,
      password,
    ))
  ) {
    await new AuditLog({
      requestId,
      resourceType: "users",
      resourceId: candidate._id,
      action: "users.activation_password_check",
      outcome: "denied",
      metadata: {
        channel: "system",
        reason: "security",
      },
    }).save();

    throw new Error("Password verification failed");
  }

  console.log("Password verification: PASSED");

  stage = "Email verification delivery";

  guard();

  await verification.request(candidate._id);

  console.log(
    "Verification email submitted to provider.",
  );

  console.log(
    "Check your inbox for the verification token.",
  );

  stage = "Email verification input";

  const token = await readVerificationToken();

  stage = "MFA enrollment";

  const enrollment =
    enrollmentService.begin(candidate._id);

  console.log("\n========================================");
  console.log("AUTHENTICATOR APP SETUP");
  console.log("========================================");

  console.log(
    "Use a private terminal. Do not record or share the secret.",
  );

  console.log("Account:", candidate.email);
  console.log("Issuer: OpenMed Solutions");
  console.log("Type: Time-based TOTP");
  console.log("Algorithm: SHA1");
  console.log("Digits: 6");
  console.log("Period: 30 seconds");
  console.log("Setup key:", enrollment.secret);

  console.log(
    "\nAdd the setup key to your authenticator app.",
  );

  let verified = false;

  while (
    enrollment.remainingAttempts() > 0 &&
    Date.now() < enrollment.expiresAt
  ) {
    const code = await readTotpCode();

    if (enrollment.verify(code)) {
      verified = true;
      break;
    }

    console.log(
      "Invalid authenticator code. Remaining attempts:",
      enrollment.remainingAttempts(),
    );
  }

  if (!verified) {
    throw new Error("MFA verification failed");
  }

  console.log("MFA verification: PASSED");

  stage = "Recovery code preparation";

  const prepared = await enrollment.prepare();

  stage = "Account activation transaction";

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(
      async () => {
        guard();

        const role = await Role.findOne({
          _id: rootRole._id,
          slug: "super-admin",
          name: systemRoles["super-admin"],
          isSystem: true,
          disabledAt: null,
          deletedAt: null,
        })
          .session(session)
          .orFail();

        const locked =
          await Role.collection.updateOne(
            { _id: role._id },
            {
              $inc: {
                __v: 1,
              },
            },
            { session },
          );

        if (locked.matchedCount !== 1) {
          throw new Error(
            "Super Admin role unavailable",
          );
        }

        const rights = await resolveRoles(
          [role._id],
          session,
        );

        if (
          !rights ||
          rights.roles.length !== 1 ||
          rights.roles[0] !== "super-admin" ||
          rights.permissions.length !==
            matrix["super-admin"].length ||
          !matrix["super-admin"].every(
            (key) =>
              rights.permissions.includes(key),
          )
        ) {
          throw new Error(
            "Super Admin permissions invalid",
          );
        }

        await lockAccount(
          candidate._id,
          session,
        );

        const account = await User.findOne({
          _id: candidate._id,
          email: identity.address,
          status: "disabled",
          emailVerifiedAt: null,
          passwordChangedAt: {
            $type: "date",
          },
          passwordHash: candidate.passwordHash,
          credentialVersion:
            candidate.credentialVersion,
          roleIds: [role._id],
        })
          .select(
            "+passwordHash +credentialVersion",
          )
          .session(session);

        if (!account) {
          throw new Error(
            "Account changed during activation",
          );
        }

        if (
          await User.exists({
            _id: {
              $ne: account._id,
            },
            roleIds: role._id,
          }).session(session)
        ) {
          throw new Error(
            "Another Super Admin account exists",
          );
        }

        const emailVerified =
          await verification.consume(
            account._id,
            token,
            session,
          );

        if (!emailVerified) {
          throw new Error(
            "Email verification failed or expired",
          );
        }

        await prepared.persist(session);

        const now = new Date();

        account.emailVerifiedAt = now;
        account.status = "active";
        account.credentialVersion += 1;

        await account.save({
          session,
        });

        await revokeRecords(
          account._id,
          now,
          session,
        );

        await new AuditLog({
          requestId,
          resourceType: "users",
          resourceId: account._id,
          action: "users.email_verified",
          outcome: "success",
          metadata: {
            channel: "system",
            reason: "security",
          },
        }).save({
          session,
        });

        await new AuditLog({
          requestId,
          resourceType: "users",
          resourceId: account._id,
          action: "users.mfa_enrolled",
          outcome: "success",
          metadata: {
            channel: "system",
            reason: "security",
          },
        }).save({
          session,
        });

        await new AuditLog({
          requestId,
          resourceType: "users",
          resourceId: account._id,
          action: "users.activate",
          outcome: "success",
          metadata: {
            channel: "system",
            reason: "maintenance",
          },
        }).save({
          session,
        });

        guard();
      },
      {
        readPreference: "primary",
        readConcern: {
          level: "snapshot",
        },
        writeConcern: {
          w: "majority",
        },
      },
    );
  } finally {
    await session.endSession();
  }

  stage = "Recovery code delivery";

  console.log("\n========================================");
  console.log("PRODUCTION ADMIN ACCOUNT ACTIVATED");
  console.log("========================================");
  console.log("Role: Super Admin");
  console.log("Account status: ACTIVE");
  console.log("Email verification: VERIFIED");
  console.log("MFA enrollment: VERIFIED");
  console.log("Audit records: SAVED");

  console.log("\nRECOVERY CODES");
  console.log("----------------------------------------");

  for (const code of prepared.recoveryCodes) {
    console.log(code);
  }

  console.log("----------------------------------------");
  console.log(
    "Store these codes securely in a password manager.",
  );

  console.log(
    "Each recovery code can be used only once.",
  );

  console.log(
    "Never share these codes or commit them to Git.",
  );

  console.log(
    "Production login requires API integration.",
  );

  console.log("========================================\n");
}

try {
  await main();
} catch {
  console.error(
    "\nProduction administrator activation: FAILED",
  );

  console.error("Failed stage:", stage);

  console.error(
    "Reason: Operation could not be completed.",
  );

  console.error(
    "Check the account state before retrying.",
  );

  process.exitCode = 1;
} finally {
  process.stdin.pause();

  try {
    await disconnectDatabase();
  } catch {
    process.exitCode = 1;
  }
}
