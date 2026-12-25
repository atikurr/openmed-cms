import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import mongoose from "mongoose";

import { env } from "../src/config/env.js";
import { permissions } from "../src/database/seeds.js";
import { systemRoles } from "../src/modules/auth/auth.validation.js";
import { resolveRoles } from "../src/modules/auth/authorization.js";
import { AuditLog } from "../src/modules/auth/history.model.js";
import { Permission, Role } from "../src/modules/auth/identity.model.js";
import { matrix } from "../src/modules/auth/permissions.js";

const DATABASE_NAME = "openmed_cms";
const EXPECTED_HOST = "openmed-cluster.nnrcen0.mongodb.net";

async function main(): Promise<void> {
  if (env.NODE_ENV !== "development" || env.MONGODB_DB_NAME !== DATABASE_NAME) {
    throw new Error("Only the development database is allowed");
  }

  const target = new mongoose.mongo.MongoClient(env.MONGODB_URI).options;

  if (target.srvHost !== EXPECTED_HOST || target.tls === false) {
    throw new Error("Unapproved database cluster");
  }

  mongoose.set("autoCreate", false);
  mongoose.set("autoIndex", false);
  mongoose.set("strictQuery", true);

  await mongoose.connect(env.MONGODB_URI, {
    dbName: DATABASE_NAME,
    autoCreate: false,
    autoIndex: false,
    tls: true,
    serverSelectionTimeoutMS: env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    connectTimeoutMS: env.MONGODB_CONNECT_TIMEOUT_MS,
  });

  if (
    mongoose.connection.readyState !== 1 ||
    mongoose.connection.name !== DATABASE_NAME ||
    mongoose.connection.db?.databaseName !== DATABASE_NAME
  ) {
    throw new Error("Database identity verification failed");
  }

  console.log("Environment: development");
  console.log("Cluster:", EXPECTED_HOST);
  console.log("Database:", DATABASE_NAME);

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let confirmation: string;

  try {
    confirmation = await terminal.question(
      "Type INITIALIZE DEVELOPMENT to continue: ",
    );
  } finally {
    terminal.close();
  }

  if (confirmation !== "INITIALIZE DEVELOPMENT") {
    console.log("Initialization cancelled.");
    return;
  }

  // Prepare required collections and declared indexes.
  await Permission.createCollection();
  await Role.createCollection();
  await AuditLog.createCollection();

  await Permission.createIndexes();
  await Role.createIndexes();
  await AuditLog.createIndexes();

  const requestId = randomUUID();
  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(
      async () => {
        let createdPermissions = 0;
        let preservedPermissions = 0;
        let createdRoles = 0;
        let preservedRoles = 0;

        const permissionIds = new Map<string, mongoose.Types.ObjectId>();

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

        for (const [slug, name] of Object.entries(systemRoles)) {
          const keys = matrix[slug as keyof typeof matrix];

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
              existing.deletedAt ||
              !(await resolveRoles([existing._id], session))
            ) {
              throw new Error("Existing role conflict");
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

          if (!(await resolveRoles([role._id], session))) {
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

        return {
          createdPermissions,
          preservedPermissions,
          createdRoles,
          preservedRoles,
        };
      },
      {
        readPreference: "primary",
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      },
    );

    console.log("\n========================================");
    console.log("OPENMED ADMIN INITIALIZATION");
    console.log("========================================");
    console.log("Permissions created:", result.createdPermissions);
    console.log("Permissions preserved:", result.preservedPermissions);
    console.log("Roles created:", result.createdRoles);
    console.log("Roles preserved:", result.preservedRoles);
    console.log("Role verification: PASSED");
    console.log("Initialization: SUCCESS");
    console.log("Admin accounts created: 0");
    console.log("========================================\n");
  } finally {
    await session.endSession();
  }
}

try {
  await main();
} catch {
  console.error("Admin initialization failed.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
