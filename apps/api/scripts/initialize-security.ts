
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import {
  connectDatabase,
  disconnectDatabase,
} from "../src/config/database.js";

import { env } from "../src/config/env.js";

import {
  productionDatabaseGuard,
} from "../src/config/production-database.guard.js";

import {
  initializeSecurityIndexes,
} from "../src/config/security-indexes.js";

async function main(): Promise<void> {
  if (
    env.NODE_ENV !== "production" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OPENMED_DEV_AUTH_ENABLED === "true"
  ) {
    throw new Error(
      "Production security initialization unavailable",
    );
  }

  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error(
      "Interactive terminal required",
    );
  }

  const expectedDatabase =
    process.env.OPENMED_EXPECTED_DATABASE;

  const expectedHost =
    process.env.OPENMED_EXPECTED_MONGODB_HOST;

  if (
    !expectedDatabase ||
    !expectedHost ||
    expectedDatabase !== env.MONGODB_DB_NAME
  ) {
    throw new Error(
      "Invalid production database configuration",
    );
  }

  await connectDatabase();

  const guard = productionDatabaseGuard();

  guard();

  console.log("\n========================================");
  console.log("OPENMED SECURITY INITIALIZATION");
  console.log("========================================");
  console.log("Environment: production");
  console.log("Database:", expectedDatabase);
  console.log("Cluster:", expectedHost);
  console.log("Database connection: VERIFIED");

  console.log(
    "\nThis operation creates security collections and indexes.",
  );

  console.log(
    "Existing application records will not be deleted by this script.",
  );

  const terminal = createInterface({
    input: stdin,
    output: stdout,
  });

  const expected =
    `INITIALIZE SECURITY ${expectedDatabase}`;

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

  await initializeSecurityIndexes();

  guard();

  console.log("\n========================================");
  console.log("SECURITY INITIALIZATION COMPLETED");
  console.log("========================================");
  console.log("Database identity: VERIFIED");
  console.log("Security collections: INITIALIZED");
  console.log("Security indexes: INITIALIZED");
  console.log("Initialization: SUCCESS");
  console.log("========================================\n");
}

try {
  await main();
} catch {
  console.error(
    "Production security initialization failed.",
  );

  process.exitCode = 1;
} finally {
  stdin.pause();

  try {
    await disconnectDatabase();
  } catch {
    process.exitCode = 1;
  }
}
