import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";

import mongoose from "mongoose";

import { env } from "../src/config/env.js";
import { email } from "../src/modules/auth/auth.validation.js";
import { resolveRoles } from "../src/modules/auth/authorization.js";
import { developmentGuard } from "../src/modules/auth/development.guard.js";
import { AuditLog } from "../src/modules/auth/history.model.js";
import { Role, User } from "../src/modules/auth/identity.model.js";
import { readMaskedPassword } from "../src/modules/auth/password-prompt.js";
import { supportedHash, verifyPassword } from "../src/modules/auth/password.js";
import { matrix } from "../src/modules/auth/permissions.js";

const DATABASE_NAME = "openmed_cms";
const EXPECTED_HOST = "openmed-cluster.nnrcen0.mongodb.net";

let stage = "Environment verification";

async function main(): Promise<void> {
  if (
    env.NODE_ENV !== "development" ||
    process.env.NODE_ENV !== "development" ||
    env.MONGODB_DB_NAME !== DATABASE_NAME ||
    process.env.OPENMED_DEV_AUTH_ENABLED !== "false"
  ) {
    throw new Error("Invalid development environment");
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Interactive terminal required");
  }

  const target = new mongoose.mongo.MongoClient(env.MONGODB_URI).options;

  if (
    target.srvHost !== EXPECTED_HOST ||
    target.tls === false ||
    target.tlsInsecure === true ||
    target.tlsAllowInvalidCertificates === true ||
    target.tlsAllowInvalidHostnames === true
  ) {
    throw new Error("Invalid database target");
  }

  mongoose.set("autoCreate", false);
  mongoose.set("autoIndex", false);
  mongoose.set("strictQuery", true);

  stage = "Database connection";

  await mongoose.connect(env.MONGODB_URI, {
    dbName: DATABASE_NAME,
    autoCreate: false,
    autoIndex: false,
    tls: true,
    serverSelectionTimeoutMS: env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    connectTimeoutMS: env.MONGODB_CONNECT_TIMEOUT_MS,
  });

  const guard = developmentGuard();

  guard();

  console.log("\n========================================");
  console.log("OPENMED ADMIN ACTIVATION");
  console.log("========================================");
  console.log("Environment: development");
  console.log("Database:", DATABASE_NAME);
  console.log("Database connection: VERIFIED");
  console.log("Email verification: NOT PERFORMED");
  console.log("Production access: DISABLED");

  stage = "Account confirmation";

  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const identity = await (async () => {
    try {
      const address = email.parse(await terminal.question("Admin email: "));

      const confirmation = await terminal.question(
        "Type ACTIVATE DEVELOPMENT ADMIN to continue: ",
      );

      return {
        address,
        confirmed: confirmation === "ACTIVATE DEVELOPMENT ADMIN",
      };
    } finally {
      terminal.close();
    }
  })();

  if (!identity.confirmed) {
    console.log("Activation cancelled.");
    return;
  }

  if (identity.address.endsWith("@example.test")) {
    throw new Error("Invalid administrator email");
  }

  stage = "Account lookup";

  const account = await User.findOne({
    email: identity.address,
    status: "disabled",
    emailVerifiedAt: null,
  }).select("+passwordHash +credentialVersion");

  if (
    !account ||
    !supportedHash(account.passwordHash) ||
    !account.passwordChangedAt ||
    !Number.isSafeInteger(account.credentialVersion) ||
    account.credentialVersion < 1 ||
    account.credentialVersion >= 2147483647
  ) {
    throw new Error("Account is not eligible for activation");
  }

  stage = "Password verification";

  console.log("\nEnter your existing administrator password.");

  const password = await readMaskedPassword();

  if (!(await verifyPassword(account.passwordHash, password))) {
    throw new Error("Password verification failed");
  }

  console.log("Password verification: PASSED");

  stage = "Activation transaction";

  const requestId = randomUUID();
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(
      async () => {
        guard();

        const role = await Role.findOne({
          slug: "super-admin",
          isSystem: true,
          disabledAt: null,
          deletedAt: null,
        })
          .session(session)
          .orFail();

        const locked = await Role.collection.updateOne(
          { _id: role._id },
          { $inc: { __v: 1 } },
          { session },
        );

        if (locked.matchedCount !== 1) {
          throw new Error("Super Admin role unavailable");
        }

        const rights = await resolveRoles([role._id], session);

        if (
          !rights ||
          rights.roles.length !== 1 ||
          rights.roles[0] !== "super-admin" ||
          rights.permissions.length !== matrix["super-admin"].length ||
          !matrix["super-admin"].every((key) =>
            rights.permissions.includes(key),
          )
        ) {
          throw new Error("Super Admin permissions invalid");
        }

        const user = await User.findOne({
          _id: account._id,
          email: identity.address,
          status: "disabled",
          emailVerifiedAt: null,
          passwordChangedAt: { $type: "date" },
          passwordHash: account.passwordHash,
          credentialVersion: account.credentialVersion,
          roleIds: [role._id],
        })
          .select("+passwordHash +credentialVersion")
          .session(session)
          .orFail();

        const otherAdmin = await User.exists({
          _id: { $ne: user._id },
          roleIds: role._id,
        }).session(session);

        if (otherAdmin) {
          throw new Error("Another Super Admin exists");
        }

        user.status = "active";
        user.credentialVersion++;

        await user.save({ session });

        await new AuditLog({
          resourceType: "users",
          resourceId: user._id,
          requestId,
          action: "users.activate",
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
    console.log("ADMIN ACTIVATION COMPLETE");
    console.log("========================================");
    console.log("Account status: ACTIVE");
    console.log("Role: Super Admin");
    console.log("Permissions:", matrix["super-admin"].length);
    console.log("Email verification: PENDING");
    console.log("MFA enrollment: PENDING");
    console.log("Authentication switch: DISABLED");
    console.log("Production access: DISABLED");
    console.log("Audit record: SAVED");
    console.log("========================================\n");
  } finally {
    await session.endSession();
  }
}

const safeErrors = new Set([
  "Invalid development environment",
  "Interactive terminal required",
  "Invalid database target",
  "Invalid administrator email",
  "Account is not eligible for activation",
  "Password verification failed",
  "Super Admin role unavailable",
  "Super Admin permissions invalid",
  "Another Super Admin exists",
  "Password input cancelled",
  "Passwords do not match",
  "Password must contain at least 15 characters",
]);

try {
  await main();
} catch (error) {
  console.error("\nAdmin activation: FAILED");
  console.error("Failed stage:", stage);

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
