
import mongoose from "mongoose";

import { logger } from "./logger.js";
import { env } from "./env.js";

let connectionPromise: Promise<void> | undefined;

// Verify the active MongoDB connection and database identity.
export const isDatabaseConnected = (): boolean => {
  const connection = mongoose.connection;

  return (
    connection.readyState === 1 &&
    connection.name === env.MONGODB_DB_NAME &&
    connection.db?.databaseName === env.MONGODB_DB_NAME
  );
};

// Establish a shared MongoDB connection.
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

      const production = env.NODE_ENV === "production";

      await mongoose.connect(env.MONGODB_URI, {
        dbName: env.MONGODB_DB_NAME,

        serverSelectionTimeoutMS:
          env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,

        connectTimeoutMS:
          env.MONGODB_CONNECT_TIMEOUT_MS,

        maxPoolSize: env.MONGODB_MAX_POOL_SIZE,

        minPoolSize: env.MONGODB_MIN_POOL_SIZE,

        ...(production ? { tls: true } : {}),

        autoIndex: env.NODE_ENV === "development",

        autoCreate: env.NODE_ENV === "development",
      });

      if (!isDatabaseConnected()) {
        await mongoose.disconnect();

        throw new Error("Database identity verification failed");
      }

      logger.info("Database connected");
    } catch {
      // Never expose MongoDB driver errors or their causes.
      const failure = new Error("Database connection failed");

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
  try {
    await mongoose.disconnect();

    logger.info("Database disconnected");
  } catch {
    const failure = new Error("Database disconnection failed");

    logger.error(
      { err: failure },
      "Database disconnection failed",
    );

    throw failure;
  }
};
