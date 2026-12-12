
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

    console.log("MongoDB connected successfully");
  } catch (error: unknown) {
    console.error("MongoDB connection failed");

    // Development-only error diagnostics
    if (
      env.NODE_ENV === "development" &&
      error instanceof Error
    ) {
      console.error("Error Name:", error.name);

      const safeMessage = error.message.replace(
        /mongodb(?:\+srv)?:\/\/[^\s]+/gi,
        "[REDACTED_MONGODB_URI]",
      );

      console.error("Error Message:", safeMessage);
    }

    // Preserve the original error
    throw new Error("Database connection failed", {
      cause: error,
    });
  }
};

// Close MongoDB connection
export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();

  console.log("MongoDB disconnected successfully");
};

// Check MongoDB connection state
export const isDatabaseConnected = (): boolean => {
  return mongoose.connection.readyState === 1;
};
