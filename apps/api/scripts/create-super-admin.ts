import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import mongoose from "mongoose";

import { env } from "../src/config/env.js";
import {
  displayName,
  email,
  systemRoles,
} from "../src/modules/auth/auth.validation.js";
import { resolveRoles } from "../src/modules/auth/authorization.js";
import { AuditLog } from "../src/modules/auth/history.model.js";
import { Role, User } from "../src/modules/auth/identity.model.js";
import { readMaskedPassword } from "../src/modules/auth/password-prompt.js";
import { hashPassword, passwordInput } from "../src/modules/auth/password.js";
import { matrix } from "../src/modules/auth/permissions.js";

const DATABASE_NAME = "openmed_cms";
const EXPECTED_HOST = "openmed-cluster.nnrcen0.mongodb.net";

let currentStage = "Environment verification";

async function main(): Promise<void> {
  if (env.NODE_ENV !== "development" || env.MONGODB_DB_NAME !== DATABASE_NAME) {
    throw new Error("Only the development database is allowed");
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Interactive terminal required");
  }

  const target = new mongoose.mongo.MongoClient(env.MONGODB_URI).options;

  if (target.srvHost !== EXPECTED_HOST || target.tls === false) {
    throw new Error("Unapproved database cluster");
  }

  mongoose.set("autoCreate", false);
  mongoose.set("autoIndex", false);
  mongoose.set("strictQuery", true);

  currentStage = "Database connection";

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

  console.log("\n========================================");
  console.log("OPENMED SUPER ADMIN ACCOUNT SETUP");
  console.log("========================================");
  console.log("Environment: development");
  console.log("Database:", DATABASE_NAME);
  console.log("Cluster:", EXPECTED_HOST);
  console.log("Database connection: VERIFIED");

  currentStage = "Account information";

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const identity = await (async () => {
    try {
      const name = displayName.parse(await terminal.question("Display name: "));

      const address = email.parse(await terminal.question("Email address: "));

      const confirmation = await terminal.question(
        "Type CREATE DEVELOPMENT ADMIN to continue: ",
      );

      return {
        name,
        address,
        confirmed: confirmation === "CREATE DEVELOPMENT ADMIN",
      };
    } finally {
      terminal.close();
    }
  })();

  if (!identity.confirmed) {
    console.log("Account creation cancelled.");
    return;
  }

  currentStage = "Existing account verification";

  if (await User.exists({ email: identity.address })) {
    throw new Error("Account already exists");
  }

  currentStage = "Password input";

  console.log("\nPassword must contain at least 15 characters.");

  const password = await readMaskedPassword();

  currentStage = "Password validation";

  if (!passwordInput.safeParse(password).success) {
    throw new Error("Password does not meet the policy");
  }

  console.log("Password validation: PASSED");

  currentStage = "Password hashing";

  const passwordHash = await hashPassword(password);

  console.log("Argon2id hashing: PASSED");

  currentStage = "User collection and indexes";

  await User.createCollection();
  await User.createIndexes();

  currentStage = "Account creation transaction";

  const requestId = randomUUID();
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(
      async () => {
        const role = await Role.findOne({
          slug: "super-admin",
          name: systemRoles["super-admin"],
          isSystem: true,
          disabledAt: null,
          deletedAt: null,
        })
          .session(session)
          .orFail();

        await Role.collection.updateOne(
          { _id: role._id },
          { $inc: { __v: 1 } },
          { session },
        );

        const rights = await resolveRoles([role._id], session);

        if (
          !rights ||
          rights.permissions.length !== matrix["super-admin"].length ||
          !matrix["super-admin"].every((key) =>
            rights.permissions.includes(key),
          )
        ) {
          throw new Error("Super Admin permissions invalid");
        }

        if (
          await User.exists({
            email: identity.address,
          }).session(session)
        ) {
          throw new Error("Account already exists");
        }

        if (
          await User.exists({
            roleIds: role._id,
          }).session(session)
        ) {
          throw new Error("Super Admin already provisioned");
        }

        const user = await new User({
          displayName: identity.name,
          email: identity.address,
          passwordHash,
          passwordChangedAt: new Date(),
          roleIds: [role._id],
          status: "disabled",
        }).save({ session });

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
        }).save({ session });
      },
      {
        readPreference: "primary",
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      },
    );

    console.log("\n========================================");
    console.log("SUPER ADMIN ACCOUNT CREATED");
    console.log("========================================");
    console.log("Database:", DATABASE_NAME);
    console.log("Role: Super Admin");
    console.log("Permissions:", matrix["super-admin"].length);
    console.log("Password storage: Argon2id");
    console.log("Account status: DISABLED");
    console.log("Email verification: PENDING");
    console.log("MFA enrollment: PENDING");
    console.log("Login activation: PENDING");
    console.log("Account creation: SUCCESS");
    console.log("========================================\n");
  } finally {
    await session.endSession();
  }
}

const safeErrors = new Set([
  "Only the development database is allowed",
  "Interactive terminal required",
  "Unapproved database cluster",
  "Database identity verification failed",
  "Account already exists",
  "Password input cancelled",
  "Password must contain at least 15 characters",
  "Passwords do not match",
  "Password does not meet the policy",
  "Super Admin permissions invalid",
  "Super Admin already provisioned",
]);

try {
  await main();
} catch (error) {
  console.error("\nAccount creation: FAILED");
  console.error("Failed stage:", currentStage);

  if (error instanceof Error && safeErrors.has(error.message)) {
    console.error("Reason:", error.message);
  } else {
    console.error("Reason: Operation could not be completed.");
  }

  process.exitCode = 1;
} finally {
  process.stdin.pause();
  await mongoose.disconnect();
}
