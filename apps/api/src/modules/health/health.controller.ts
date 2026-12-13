
import type { Request, Response } from "express";

import {
  APP_CONSTANTS,
  HTTP_STATUS,
} from "../../constants/app.constants.js";

import { isDatabaseConnected } from "../../config/database.js";

import {
  sendSuccess,
  sendError,
} from "../../utils/api-response.js";

// ==========================================
// HEALTH CHECK
// ==========================================

export const getHealth = (
  _req: Request,
  res: Response,
): void => {
  res.setHeader("Cache-Control", "no-store");

  sendSuccess(res, {
    service: APP_CONSTANTS.API_NAME,
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
};

// ==========================================
// DATABASE READINESS CHECK
// ==========================================

export const getReadiness = (
  _req: Request,
  res: Response,
): void => {
  res.setHeader("Cache-Control", "no-store");

  const databaseConnected = isDatabaseConnected();

  if (!databaseConnected) {
    sendError(
      res,
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      "SERVICE_UNAVAILABLE",
      "Database is not ready.",
    );

    return;
  }

  sendSuccess(res, {
    service: APP_CONSTANTS.API_NAME,
    status: "ready",
    database: "connected",
    timestamp: new Date().toISOString(),
  });
};
