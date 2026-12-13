
import { logger } from "./config/logger.js";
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

  logger.info({ signal }, "Shutdown started");

  const timeout = setTimeout(() => {
    logger.fatal("Shutdown timed out");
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

      logger.info("HTTP server closed");
    }

    await disconnectDatabase();

    logger.info("Shutdown complete");

    process.exitCode = exitCode;
  } catch (err) {
    logger.error({ err }, "Shutdown failed");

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
    logger.info("Database connecting");

    await connectDatabase();

    if (isShuttingDown) {
      await disconnectDatabase();
      return;
    }

    // Initialize HTTP server
    server = app.listen(env.PORT, "127.0.0.1");

    // Handle server startup errors
    server.on("error", (error: NodeJS.ErrnoException) => {
      logger.error({ err: error, port: env.PORT }, "Server listen failed");
      void shutdown("SERVER_ERROR", 1);
    });

    // Log only after successful server startup
    server.once("listening", () => {
      logger.info({ port: env.PORT }, "Server listening");
    });
  } catch (err) {
    logger.fatal({ err }, "Startup failed");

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
