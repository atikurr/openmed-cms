
import mongoose from "mongoose";

import { logger } from "./logger.js";
import { env } from "./env.js";

import {
  productionDatabaseGuard,
  validateProductionDatabaseTarget,
} from "./production-database.guard.js";

let connectionPromise: Promise<void> | undefined;

let verifiedProductionConnection:
  | (() => void)
  | undefined;

const production =
  env.NODE_ENV === "production";

// Verify the active MongoDB connection and database identity.
export const isDatabaseConnected = (): boolean => {
  const connection = mongoose.connection;

  const connected =
    connection.readyState === 1 &&
    connection.name === env.MONGODB_DB_NAME &&
    connection.db?.databaseName ===
      env.MONGODB_DB_NAME;

  if (!connected) {
    return false;
  }

  if (production) {
    try {
      if (!verifiedProductionConnection) {
        return false;
      }

      verifiedProductionConnection();
    } catch {
      return false;
    }
  }

  return true;
};

// Establish a shared and verified MongoDB connection.
export const connectDatabase = async (): Promise<void> => {
  if (isDatabaseConnected()) {
    return;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async (): Promise<void> => {
    try {
      mongoose.set("strictQuery", true);

      // Validate the production target before connecting.
      if (production) {
        validateProductionDatabaseTarget();

        verifiedProductionConnection = undefined;

        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
      }

      await mongoose.connect(env.MONGODB_URI, {
        dbName: env.MONGODB_DB_NAME,

        serverSelectionTimeoutMS:
          env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,

        connectTimeoutMS:
          env.MONGODB_CONNECT_TIMEOUT_MS,

        maxPoolSize:
          env.MONGODB_MAX_POOL_SIZE,

        minPoolSize:
          env.MONGODB_MIN_POOL_SIZE,

        ...(production
          ? {
              tls: true,
              tlsInsecure: false,
              tlsAllowInvalidCertificates: false,
              tlsAllowInvalidHostnames: false,
            }
          : {}),

        autoIndex:
          env.NODE_ENV === "development",

        autoCreate:
          env.NODE_ENV === "development",
      });

      // Verify the actual connected production database.
      if (production) {
        verifiedProductionConnection =
          productionDatabaseGuard();

        verifiedProductionConnection();
      }

      if (!isDatabaseConnected()) {
        throw new Error(
          "Database identity verification failed",
        );
      }

      logger.info(
        "Database connected and verified",
      );
    } catch {
      verifiedProductionConnection = undefined;

      try {
        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
      } catch {
        logger.error(
          "Database connection cleanup failed",
        );
      }

      // Never expose MongoDB driver errors or their causes.
      const failure = new Error(
        "Database connection failed",
      );

      logger.error(
        { err: failure },
        "Database connection failed",
      );

      throw failure;
    }
  })().finally(() => {
    connectionPromise = undefined;
  });

  return connectionPromise;
};

// Gracefully disconnect MongoDB.
export const disconnectDatabase = async (): Promise<void> => {
  verifiedProductionConnection = undefined;

  try {
    await mongoose.disconnect();

    logger.info("Database disconnected");
  } catch {
    const failure = new Error(
      "Database disconnection failed",
    );

    logger.error(
      { err: failure },
      "Database disconnection failed",
    );

    throw failure;
  }
};
