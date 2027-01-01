import type mongoose from "mongoose";

const PRODUCTION_DATABASE = "openmed_cms_production";

const PRODUCTION_HOST = "openmed-regression.mongodb.net";

const TEST_DATABASE = "openmed_isolated";

const DEVELOPMENT_DATABASE = "openmed_cms";

/* =========================================================
   ISOLATED DATABASE ENVIRONMENT
========================================================= */

export function databaseFixture(mode: string, marker = "") {
  const production = mode === "production";

  const name = production
    ? PRODUCTION_DATABASE
    : mode === "test"
      ? TEST_DATABASE
      : DEVELOPMENT_DATABASE;

  const auth =
    mode !== "test" && marker ? "user:" + encodeURIComponent(marker) + "@" : "";

  const uri = production
    ? `mongodb+srv://${auth}${PRODUCTION_HOST}/${name}?tls=true`
    : `mongodb://${auth}127.0.0.1:1/${name}`;

  return {
    MONGODB_URI: uri,

    MONGODB_DB_NAME: name,

    MONGODB_MIN_POOL_SIZE: "0",

    MONGODB_MAX_POOL_SIZE: "10",

    MONGODB_SERVER_SELECTION_TIMEOUT_MS: "10000",

    MONGODB_CONNECT_TIMEOUT_MS: "10000",

    OPENMED_EXPECTED_DATABASE: production ? PRODUCTION_DATABASE : undefined,

    OPENMED_EXPECTED_MONGODB_HOST: production ? PRODUCTION_HOST : undefined,

    NODE_TLS_REJECT_UNAUTHORIZED: "1",

    OPENMED_DEV_AUTH_ENABLED: "false",
  };
}

/* =========================================================
   SIMULATED DATABASE CONNECTION
========================================================= */

export function simulateConnected(instance: typeof mongoose) {
  const production = process.env.NODE_ENV === "production";

  const name = process.env.MONGODB_DB_NAME;

  if (!name) {
    throw new Error("Missing isolated database configuration.");
  }

  const client = production
    ? {
        options: {
          srvHost: PRODUCTION_HOST,
          tls: true,
          tlsInsecure: false,
          tlsAllowInvalidCertificates: false,
          tlsAllowInvalidHostnames: false,
          rejectUnauthorized: true,
        },
      }
    : undefined;

  const connection = {
    readyState: 1,

    name,

    db: {
      databaseName: name,
    },

    getClient() {
      return client;
    },
  };

  Object.defineProperty(instance, "connection", {
    configurable: true,
    value: connection,
  });

  return instance;
}
