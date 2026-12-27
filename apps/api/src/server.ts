
import { APP_CONSTANTS } from "./constants/app.constants.js";

import { logger } from "./config/logger.js";
import app, { createDevelopmentApplication } from "./app.js";
import { env } from "./config/env.js";

import {
  connectDatabase,
  disconnectDatabase,
} from "./config/database.js";

import type { Server } from "node:http";

let server: Server | undefined;
let isShuttingDown = false;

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
  } catch (error: unknown) {
    logger.error(
      { err: error },
      "Shutdown failed",
    );

    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
  }
};

const startServer = async (): Promise<void> => {
  try {
    const developmentAuthEnabled =
      process.env.OPENMED_DEV_AUTH_ENABLED === "true";

    if (
      developmentAuthEnabled &&
      (
        env.NODE_ENV !== "development" ||
        process.env.NODE_ENV !== "development"
      )
    ) {
      throw new Error(
        "Development authentication is restricted to development",
      );
    }

    logger.info("Database connecting");

    await connectDatabase();

    if (isShuttingDown) {
      await disconnectDatabase();
      return;
    }

    const activeApplication = developmentAuthEnabled
      ? await createDevelopmentApplication()
      : app;

    if (isShuttingDown) {
      await disconnectDatabase();
      return;
    }

    server = activeApplication.listen(
      env.PORT,
      "127.0.0.1",
    );

    server.on("error", () => {
      logger.error(
        { port: env.PORT },
        "Server listen failed",
      );

      void shutdown("SERVER_ERROR", 1);
    });

    server.once("listening", () => {
      const address = server?.address();

      const listeningPort =
        address && typeof address !== "string"
          ? address.port
          : env.PORT;

      logger.info(
        {
          port: listeningPort,
          developmentAuthEnabled,
        },
        "Server listening",
      );
    });
  } catch (error: unknown) {
    if (env.NODE_ENV === "test") {
      console.error(
        "[TEST STARTUP FAILURE]",
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
            }
          : "Unknown startup failure",
      );
    }

    logger.fatal("Startup failed");

    await shutdown("STARTUP_ERROR", 1);
  }
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

void startServer();
