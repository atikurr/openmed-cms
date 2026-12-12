
import type { Request, Response } from "express";

import {
  APP_CONSTANTS,
  HTTP_STATUS,
} from "../../constants/app.constants.js";

import {
  isDatabaseConnected,
} from "../../config/database.js";

// API liveness check
export const getHealth = (
  _req: Request,
  res: Response,
): void => {
  res.setHeader("Cache-Control", "no-store");

  res.status(HTTP_STATUS.OK).json({
    success: true,
    data: {
      service: APP_CONSTANTS.API_NAME,
      status: "healthy",
      timestamp: new Date().toISOString(),
    },
  });
};

// Database readiness check
export const getReadiness = (
  _req: Request,
  res: Response,
): void => {
  res.setHeader("Cache-Control", "no-store");

  const databaseConnected = isDatabaseConnected();

  res.status(
    databaseConnected
      ? HTTP_STATUS.OK
      : HTTP_STATUS.SERVICE_UNAVAILABLE,
  ).json({
    success: databaseConnected,
    data: {
      service: APP_CONSTANTS.API_NAME,
      status: databaseConnected
        ? "ready"
        : "not_ready",
      database: databaseConnected
        ? "connected"
        : "disconnected",
      timestamp: new Date().toISOString(),
    },
  });
};
