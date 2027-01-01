
import mongoose from "mongoose";

import { env } from "./env.js";

const DEVELOPMENT_DATABASE = "openmed_cms";

const DEVELOPMENT_HOST =
  "openmed-cluster.nnrcen0.mongodb.net";

export function validateProductionDatabaseTarget() {
  const expectedDatabase =
    process.env.OPENMED_EXPECTED_DATABASE;

  const expectedHost =
    process.env.OPENMED_EXPECTED_MONGODB_HOST;

  if (
    env.NODE_ENV !== "production" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OPENMED_DEV_AUTH_ENABLED === "true" ||
    process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0" ||
    !expectedDatabase ||
    !expectedHost ||
    expectedDatabase !== env.MONGODB_DB_NAME ||
    expectedDatabase.toLowerCase() === DEVELOPMENT_DATABASE ||
    expectedHost.toLowerCase() === DEVELOPMENT_HOST ||
    expectedHost !== expectedHost.toLowerCase() ||
    !/^[a-z0-9.-]+\.mongodb\.net$/.test(expectedHost)
  ) {
    throw new Error(
      "Invalid production database configuration",
    );
  }

  const origin = new URL(env.CLIENT_URL);

  if (
    origin.protocol !== "https:" ||
    origin.origin !== env.CLIENT_URL
  ) {
    throw new Error(
      "Invalid production client origin",
    );
  }

  if (
    !env.MONGODB_URI.startsWith("mongodb+srv://")
  ) {
    throw new Error(
      "Production MongoDB SRV connection required",
    );
  }

  const target = new mongoose.mongo.MongoClient(
    env.MONGODB_URI,
  ).options;

  if (
    target.srvHost !== expectedHost ||
    target.tls === false ||
    target.tlsInsecure === true ||
    target.tlsAllowInvalidCertificates === true ||
    target.tlsAllowInvalidHostnames === true ||
    target.rejectUnauthorized === false ||
    target.checkServerIdentity
  ) {
    throw new Error(
      "Unapproved production database target",
    );
  }

  return Object.freeze({
    database: expectedDatabase,
    host: expectedHost,
  });
}

export function productionDatabaseGuard() {
  const expected =
    validateProductionDatabaseTarget();

  const connection = mongoose.connection;

  if (connection.readyState !== 1) {
    throw new Error(
      "Production database unavailable",
    );
  }

  const client = connection.getClient();

  function check(): void {
    const current =
      validateProductionDatabaseTarget();

    if (
      current.database !== expected.database ||
      current.host !== expected.host
    ) {
      throw new Error(
        "Production database configuration changed",
      );
    }

    if (
      connection.readyState !== 1 ||
      connection.name !== expected.database ||
      connection.db?.databaseName !== expected.database ||
      connection.getClient() !== client ||
      client.options.srvHost !== expected.host ||
      client.options.tls !== true ||
      client.options.tlsInsecure === true ||
      client.options.tlsAllowInvalidCertificates === true ||
      client.options.tlsAllowInvalidHostnames === true ||
      client.options.rejectUnauthorized === false ||
      client.options.checkServerIdentity
    ) {
      throw new Error(
        "Verified production database target required",
      );
    }
  }

  check();

  return check;
}
