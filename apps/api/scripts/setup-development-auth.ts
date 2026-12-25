import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";

const envPath = fileURLToPath(new URL("../.env", import.meta.url));

function main(): void {
  if (!existsSync(envPath)) {
    throw new Error("Development environment file not found");
  }

  const existing = readFileSync(envPath, "utf8");
  const values = parse(existing);

  if (
    values.NODE_ENV !== "development" ||
    values.MONGODB_DB_NAME !== "openmed_cms"
  ) {
    throw new Error("Development environment required");
  }

  const names = [
    "OPENMED_DEV_AUTH_ENABLED",
    "OPENMED_DEV_MFA_KEY",
    "OPENMED_DEV_MFA_KEY_VERSION",
  ];

  if (names.some((name) => Object.hasOwn(values, name))) {
    throw new Error("Existing authentication configuration detected");
  }

  const key = randomBytes(32).toString("hex");

  const configuration = [
    "",
    "# Development authentication",
    "OPENMED_DEV_AUTH_ENABLED=false",
    `OPENMED_DEV_MFA_KEY=${key}`,
    "OPENMED_DEV_MFA_KEY_VERSION=1",
    "",
  ].join("\n");

  appendFileSync(envPath, configuration, {
    encoding: "utf8",
    flag: "a",
  });

  console.log("========================================");
  console.log("OPENMED DEVELOPMENT AUTH SETUP");
  console.log("========================================");
  console.log("Environment: development");
  console.log("MFA encryption: AES-256-GCM");
  console.log("MFA key generation: SUCCESS");
  console.log("MFA key storage: SERVER ENVIRONMENT");
  console.log("MFA key version: 1");
  console.log("Authentication: DISABLED");
  console.log("Database changes: NONE");
  console.log("========================================");
}

try {
  main();
} catch {
  console.error("Development authentication setup failed.");
  console.error(
    "Check the environment configuration without exposing secrets.",
  );
  process.exitCode = 1;
}
