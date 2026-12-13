import { logger } from "./logger.js";
import mongoose from "mongoose";

import { env } from "./env.js";

// Recheck the active handle on every readiness request, including after reconnects.
export const isDatabaseConnected = (): boolean => {
  const connection = mongoose.connection;
  return (
    connection.readyState === 1 &&
    connection.name === env.MONGODB_DB_NAME &&
    connection.db?.databaseName === env.MONGODB_DB_NAME
  );
};

export const connectDatabase = async (): Promise<void> => {
  try {
    mongoose.set("strictQuery", true);

    const production = env.NODE_ENV === "production";
    await mongoose.connect(env.MONGODB_URI, {
      dbName: env.MONGODB_DB_NAME,
      serverSelectionTimeoutMS: env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
      connectTimeoutMS: env.MONGODB_CONNECT_TIMEOUT_MS,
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
    const failure = new Error("Database connection failed");
    logger.error({ err: failure }, "Database connection failed");
    throw failure;
  }
};

// Close MongoDB connection
export const disconnectDatabase = async (): Promise<void> => {
  try {
    await mongoose.disconnect();
  } catch {
    throw new Error("Database disconnection failed");
  }

  logger.info("Database disconnected");
};
