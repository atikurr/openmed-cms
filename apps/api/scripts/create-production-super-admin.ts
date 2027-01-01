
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
  displayName,
  email,
  systemRoles,
} from "../src/modules/auth/auth.validation.js";

import {
  resolveRoles,
} from "../src/modules/auth/authorization.js";

import {
  AuditLog,
} from "../src/modules/auth/history.model.js";

import {
  Role,
  User,
} from "../src/modules/auth/identity.model.js";

import {
  readMaskedPassword,
} from "../src/modules/auth/password-prompt.js";

import {
  hashPassword,
  passwordInput,
} from "../src/modules/auth/password.js";

import {
  matrix,
} from "../src/modules/auth/permissions.js";

let stage = "Environment verification";

async function main(): Promise<void> {
  if (
    env.NODE_ENV !== "production" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OPENMED_DEV_AUTH_ENABLED === "true"
  ) {
    throw new Error("Invalid production environment");
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Interactive terminal required");
  }

  stage = "Database connection";

  await connectDatabase();

  const guard = productionDatabaseGuard();

  guard();

  console.log("\n========================================");
  console.log("OPENMED PRODUCTION SUPER ADMIN SETUP");
  console.log("========================================");
  console.log("Environment: production");
  console.log("Database:", env.MONGODB_DB_NAME);
  console.log(
    "Cluster:",
    process.env.OPENMED_EXPECTED_MONGODB_HOST,
  );
  console.log("Database connection: VERIFIED");

  stage = "Account information";

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const identity = await (async () => {
    try {
      const name = displayName.parse(
        await terminal.question("Display name: "),
      );

      const address = email.parse(
        await terminal.question("Email address: "),
      );

      if (
        address.toLowerCase().endsWith("@example.test")
      ) {
        throw new Error("Invalid production email");
      }

      const expected =
        `CREATE PRODUCTION ADMIN ${env.MONGODB_DB_NAME}`;

      const confirmation = await terminal.question(
        `Type "${expected}" to continue: `,
      );

      return {
        name,
        address,
        confirmed: confirmation === expected,
      };
    } finally {
      terminal.close();
    }
  })();

  if (!identity.confirmed) {
    console.log("Account creation cancelled.");
    return;
  }

  guard();

  stage = "Existing account verification";

  if (
    await User.exists({
      email: identity.address,
    })
  ) {
    throw new Error("Account already exists");
  }

  stage = "Password input";

  console.log(
    "\nPassword must contain at least 15 characters.",
  );

  const password = await readMaskedPassword();

  if (!passwordInput.safeParse(password).success) {
    throw new Error(
      "Password does not meet the policy",
    );
  }

  stage = "Password hashing";

  const passwordHash = await hashPassword(password);

  stage = "Account creation transaction";

  const requestId = randomUUID();
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(
      async () => {
        guard();

        const role = await Role.findOne({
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
            {
              _id: role._id,
            },
            {
              $inc: {
                __v: 1,
              },
            },
            {
              session,
            },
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
          !matrix["super-admin"].every((key) =>
            rights.permissions.includes(key),
          )
        ) {
          throw new Error(
            "Super Admin permissions invalid",
          );
        }

        if (
          await User.exists({
            email: identity.address,
          }).session(session)
        ) {
          throw new Error(
            "Account already exists",
          );
        }

        if (
          await User.exists({
            roleIds: role._id,
          }).session(session)
        ) {
          throw new Error(
            "Super Admin already provisioned",
          );
        }

        const user = await new User({
          displayName: identity.name,
          email: identity.address,
          passwordHash,
          passwordChangedAt: new Date(),
          credentialVersion: 1,
          roleIds: [role._id],
          status: "disabled",
          emailVerifiedAt: null,
        }).save({
          session,
        });

        await new AuditLog({
          resourceType: "users",
          resourceId: user._id,
          requestId,
          action: "users.provision",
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

    console.log("\n========================================");
    console.log("PRODUCTION SUPER ADMIN CREATED");
    console.log("========================================");
    console.log("Database:", env.MONGODB_DB_NAME);
    console.log("Role: Super Admin");
    console.log(
      "Permissions:",
      matrix["super-admin"].length,
    );
    console.log("Password storage: Argon2id");
    console.log("Account status: DISABLED");
    console.log("Email verification: PENDING");
    console.log("MFA enrollment: PENDING");
    console.log("Login access: DISABLED");
    console.log("Audit record: SAVED");
    console.log("========================================\n");
  } finally {
    await session.endSession();
  }
}

const safeErrors = new Set([
  "Invalid production environment",
  "Interactive terminal required",
  "Invalid production email",
  "Account already exists",
  "Password input cancelled",
  "Password must contain at least 15 characters",
  "Passwords do not match",
  "Password does not meet the policy",
  "Super Admin role unavailable",
  "Super Admin permissions invalid",
  "Super Admin already provisioned",
]);

try {
  await main();
} catch (error) {
  console.error(
    "\nProduction Super Admin creation: FAILED",
  );

  console.error("Failed stage:", stage);

  if (
    error instanceof Error &&
    safeErrors.has(error.message)
  ) {
    console.error("Reason:", error.message);
  } else {
    console.error(
      "Reason: Operation could not be completed.",
    );
  }

  process.exitCode = 1;
} finally {
  process.stdin.pause();

  try {
    await disconnectDatabase();
  } catch {
    process.exitCode = 1;
  }
}
