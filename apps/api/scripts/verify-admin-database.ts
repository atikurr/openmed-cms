
import mongoose from "mongoose";

import { env } from "../src/config/env.js";
import { permissions } from "../src/database/seeds.js";
import {
  Permission,
  Role,
  User,
} from "../src/modules/auth/identity.model.js";

async function main(): Promise<void> {
  if (
    env.NODE_ENV !== "development" ||
    env.MONGODB_DB_NAME !== "openmed_cms"
  ) {
    throw new Error("Only the approved development database is allowed");
  }

  mongoose.set("autoCreate", false);
  mongoose.set("autoIndex", false);
  mongoose.set("strictQuery", true);

  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME,
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS:
      env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    connectTimeoutMS: env.MONGODB_CONNECT_TIMEOUT_MS,
  });

  if (
    mongoose.connection.readyState !== 1 ||
    mongoose.connection.name !== "openmed_cms" ||
    mongoose.connection.db?.databaseName !== "openmed_cms"
  ) {
    throw new Error("Database identity verification failed");
  }

  const permissionCount = await Permission.countDocuments({
    key: { $in: permissions },
    isSystem: true,
  });

  const roleCount = await Role.countDocuments({
    isSystem: true,
  });

  const superAdminRole = await Role.findOne({
    slug: "super-admin",
    isSystem: true,
    disabledAt: null,
    deletedAt: null,
  })
    .select("_id permissionIds")
    .lean();

  const adminCount = superAdminRole
    ? await User.countDocuments({
        roleIds: superAdminRole._id,
      })
    : 0;

  console.log("\n========================================");
  console.log("OPENMED ADMIN DATABASE VERIFICATION");
  console.log("========================================");
  console.log("Environment:", env.NODE_ENV);
  console.log("Database:", mongoose.connection.name);
  console.log("Connection: VERIFIED");
  console.log(
    "Permissions:",
    `${permissionCount}/${permissions.length}`,
  );
  console.log("System roles:", roleCount);
  console.log(
    "Super Admin role:",
    superAdminRole ? "EXISTS" : "NOT FOUND",
  );
  console.log(
    "Super Admin grants:",
    superAdminRole?.permissionIds.length ?? 0,
  );
  console.log("Super Admin accounts:", adminCount);
  console.log("Database changes: NONE");
  console.log("========================================\n");
}

try {
  await main();
} catch {
  console.error("Database verification failed.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
