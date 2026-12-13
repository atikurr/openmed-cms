
import { logger } from "./logger.js";
import mongoose from "mongoose";

import { env } from "./env.js";

// Establish MongoDB connection
export const connectDatabase = async (): Promise<void> => {
  try {
    mongoose.set("strictQuery", true);

    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10_000,
      connectTimeoutMS: 10_000,

      maxPoolSize: 10,
      minPoolSize: 0,

      autoIndex: env.NODE_ENV !== "production",
      autoCreate: env.NODE_ENV !== "production",
    });

    logger.info("Database connected");
  } catch (error: unknown) {
    logger.error({ err: error }, "Database connection failed");

    // Preserve the original error
    throw new Error("Database connection failed", {
      cause: error,
    });
  }
};

// Close MongoDB connection
export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();

  logger.info("Database disconnected");
};

// Check MongoDB connection state
export const isDatabaseConnected = (): boolean => {
  return mongoose.connection.readyState === 1;
};
