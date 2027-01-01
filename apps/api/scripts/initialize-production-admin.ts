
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
  initializeSecurityIndexes,
} from "../src/config/security-indexes.js";

import { permissions } from "../src/database/seeds.js";

import {
  systemRoles,
} from "../src/modules/auth/auth.validation.js";

import {
  resolveRoles,
} from "../src/modules/auth/authorization.js";

import {
  AuditLog,
} from "../src/modules/auth/history.model.js";

import {
  Permission,
  Role,
} from "../src/modules/auth/identity.model.js";

import {
  matrix,
} from "../src/modules/auth/permissions.js";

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

  await connectDatabase();

  const guard = productionDatabaseGuard();

  guard();

  console.log("\n========================================");
  console.log("OPENMED PRODUCTION ADMIN INITIALIZATION");
  console.log("========================================");
  console.log("Environment: production");
  console.log("Database:", env.MONGODB_DB_NAME);

  console.log(
    "Cluster:",
    process.env.OPENMED_EXPECTED_MONGODB_HOST,
  );

  console.log("Database connection: VERIFIED");

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const expected =
    `INITIALIZE PRODUCTION ${env.MONGODB_DB_NAME}`;

  let confirmation: string;

  try {
    confirmation = await terminal.question(
      `Type "${expected}" to continue: `,
    );
  } finally {
    terminal.close();
  }

  if (confirmation !== expected) {
    console.log("Initialization cancelled.");
    return;
  }

  guard();

  // Centralized collection and index initialization.
  await initializeSecurityIndexes();

  guard();

  const requestId = randomUUID();
  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(
      async () => {
        guard();

        let createdPermissions = 0;
        let preservedPermissions = 0;
        let createdRoles = 0;
        let preservedRoles = 0;

        const permissionIds = new Map<
          string,
          mongoose.Types.ObjectId
        >();

        for (const key of permissions) {
          const existing = await Permission.findOne({
            key,
          }).session(session);

          if (existing) {
            if (!existing.isSystem) {
              throw new Error("Permission conflict");
            }

            permissionIds.set(key, existing._id);
            preservedPermissions++;

            continue;
          }

          const permission = await new Permission({
            key,
            isSystem: true,
          }).save({ session });

          permissionIds.set(key, permission._id);
          createdPermissions++;
        }

        for (const [slug, name] of Object.entries(
          systemRoles,
        )) {
          const keys = matrix[
            slug as keyof typeof matrix
          ];

          const grants = keys.map((key) => {
            const id = permissionIds.get(key);

            if (!id) {
              throw new Error("Missing permission");
            }

            return id;
          });

          const existing = await Role.findOne({
            slug,
          }).session(session);

          if (existing) {
            if (
              !existing.isSystem ||
              existing.name !== name ||
              existing.disabledAt ||
              existing.deletedAt
            ) {
              throw new Error("Existing role conflict");
            }

            const rights = await resolveRoles(
              [existing._id],
              session,
            );

            if (
              !rights ||
              rights.roles.length !== 1 ||
              rights.roles[0] !== slug ||
              rights.permissions.length !== keys.length ||
              !keys.every((key) =>
                rights.permissions.includes(key),
              )
            ) {
              throw new Error(
                "Existing role permissions conflict",
              );
            }

            preservedRoles++;

            continue;
          }

          const role = await new Role({
            slug,
            name,
            isSystem: true,
            permissionIds: grants,
          }).save({ session });

          const rights = await resolveRoles(
            [role._id],
            session,
          );

          if (
            !rights ||
            rights.roles.length !== 1 ||
            rights.roles[0] !== slug ||
            rights.permissions.length !== keys.length ||
            !keys.every((key) =>
              rights.permissions.includes(key),
            )
          ) {
            throw new Error("Role verification failed");
          }

          await new AuditLog({
            resourceType: "roles",
            resourceId: role._id,
            requestId,
            action: "roles.grants_applied",
            outcome: "success",
            metadata: {
              channel: "system",
              reason: "policy",
            },
          }).save({ session });

          createdRoles++;
        }

        guard();

        return {
          createdPermissions,
          preservedPermissions,
          createdRoles,
          preservedRoles,
        };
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
    console.log("PRODUCTION ADMIN INITIALIZATION");
    console.log("========================================");

    console.log(
      "Permissions created:",
      result.createdPermissions,
    );

    console.log(
      "Permissions preserved:",
      result.preservedPermissions,
    );

    console.log(
      "Roles created:",
      result.createdRoles,
    );

    console.log(
      "Roles preserved:",
      result.preservedRoles,
    );

    console.log("Role verification: PASSED");
    console.log("Security collections: INITIALIZED");
    console.log("Security indexes: INITIALIZED");
    console.log("Admin accounts created: 0");
    console.log("Initialization: SUCCESS");
    console.log("========================================\n");
  } finally {
    await session.endSession();
  }
}

try {
  await main();
} catch {
  console.error(
    "Production admin initialization failed.",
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
