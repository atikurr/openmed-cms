
import type { Server } from "node:http";

import app from "./app.js";
import { env } from "./config/env.js";

import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database.js";

import { APP_CONSTANTS } from "./constants/app.constants.js";

let server: Server | undefined;
let isShuttingDown = false;

// ==========================================
// GRACEFUL APPLICATION SHUTDOWN
// ==========================================

const shutdown = async (
  signal: string,
  exitCode = 0,
): Promise<void> => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down...`);

  const timeout = setTimeout(() => {
    console.error("Forced server shutdown");
    process.exit(1);
  }, APP_CONSTANTS.SHUTDOWN_TIMEOUT_MS);

  timeout.unref();

  try {
    const activeServer = server;

    if (activeServer?.listening) {
      await new Promise<void>((resolve, reject) => {
        activeServer.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });

      console.log("HTTP server closed successfully");
    }

    await disconnectDatabase();

    console.log("Application closed successfully");

    process.exitCode = exitCode;
  } catch {
    console.error("Application shutdown failed");

    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
  }
};

// ==========================================
// APPLICATION STARTUP
// ==========================================

const startServer = async (): Promise<void> => {
  try {
    console.log("Connecting to MongoDB...");

    await connectDatabase();

    if (isShuttingDown) {
      await disconnectDatabase();
      return;
    }

    // Initialize HTTP server
    server = app.listen(env.PORT, "127.0.0.1");

    // Handle server startup errors
    server.on("error", (error: NodeJS.ErrnoException) => {
      console.error("Failed to start API server");

      console.error(
        "Error Code:",
        error.code ?? "UNKNOWN_ERROR",
      );

      if (env.NODE_ENV === "development") {
        console.error("Error Message:", error.message);
      }

      if (error.code === "EADDRINUSE") {
        console.error(
          `Port ${env.PORT} is already in use.`,
        );
      }

      if (error.code === "EACCES") {
        console.error(
          `Permission denied for port ${env.PORT}.`,
        );
      }

      void shutdown("SERVER_ERROR", 1);
    });

    // Log only after successful server startup
    server.once("listening", () => {
      console.log("=================================");
      console.log(APP_CONSTANTS.NAME);
      console.log(`Environment: ${env.NODE_ENV}`);
      console.log(`Server: http://localhost:${env.PORT}`);

      console.log(
        `Health: http://localhost:${env.PORT}${APP_CONSTANTS.API_PREFIX}/health`,
      );

      console.log(
        `Readiness: http://localhost:${env.PORT}${APP_CONSTANTS.API_PREFIX}/health/ready`,
      );

      console.log("=================================");
    });
  } catch {
    console.error("Application startup failed");

    await shutdown("STARTUP_ERROR", 1);
  }
};

// ==========================================
// OPERATING SYSTEM SIGNALS
// ==========================================

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

// ==========================================
// INITIALIZE APPLICATION
// ==========================================

void startServer();
