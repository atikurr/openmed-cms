import mongoose from "mongoose";

const DATABASE_NAME = "openmed_cms";
const EXPECTED_HOST = "openmed-cluster.nnrcen0.mongodb.net";
const EXPECTED_ORIGIN = "http://localhost:3000";

type DevelopmentEnvironment = Readonly<{
  NODE_ENV: string;
  MONGODB_DB_NAME: string;
  CLIENT_URL: string;
}>;

let configuration: DevelopmentEnvironment | undefined;

export function configureDevelopmentGuard(
  environment: DevelopmentEnvironment,
): void {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.OPENMED_DEV_AUTH_ENABLED !== "true" ||
    environment.NODE_ENV !== "development" ||
    environment.MONGODB_DB_NAME !== DATABASE_NAME ||
    environment.CLIENT_URL !== EXPECTED_ORIGIN
  ) {
    throw new Error("Invalid development guard configuration");
  }

  if (configuration) {
    if (
      configuration.NODE_ENV !== environment.NODE_ENV ||
      configuration.MONGODB_DB_NAME !== environment.MONGODB_DB_NAME ||
      configuration.CLIENT_URL !== environment.CLIENT_URL
    ) {
      throw new Error("Development guard configuration changed");
    }

    return;
  }

  configuration = Object.freeze({
    NODE_ENV: environment.NODE_ENV,
    MONGODB_DB_NAME: environment.MONGODB_DB_NAME,
    CLIENT_URL: environment.CLIENT_URL,
  });
}

export function developmentGuard() {
  if (!configuration) {
    throw new Error("Development guard not initialized");
  }

  const environment: DevelopmentEnvironment = configuration;

  const connection = mongoose.connection;

  if (connection.readyState !== 1) {
    throw new Error("Development database unavailable");
  }

  const client = connection.getClient();

  function check(): void {
    if (
      configuration !== environment ||
      process.env.NODE_ENV !== "development" ||
      process.env.OPENMED_DEV_AUTH_ENABLED !== "true" ||
      environment.NODE_ENV !== "development" ||
      environment.MONGODB_DB_NAME !== DATABASE_NAME ||
      environment.CLIENT_URL !== EXPECTED_ORIGIN ||
      connection.readyState !== 1 ||
      connection.name !== DATABASE_NAME ||
      connection.db?.databaseName !== DATABASE_NAME ||
      connection.getClient() !== client ||
      client.options.srvHost !== EXPECTED_HOST ||
      client.options.tls !== true ||
      client.options.tlsAllowInvalidCertificates === true ||
      client.options.tlsAllowInvalidHostnames === true ||
      client.options.tlsInsecure === true
    ) {
      throw new Error("Verified development authentication target required");
    }
  }

  check();

  return check;
}
