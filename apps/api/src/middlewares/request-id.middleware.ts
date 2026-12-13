
import { randomUUID } from "node:crypto";

import type { RequestHandler } from "express";

import { securityConfig } from "../config/security.js";

// ==========================================
// REQUEST ID MIDDLEWARE
// ==========================================

export const requestIdMiddleware: RequestHandler = (
  _req,
  res,
  next,
): void => {
  // Generate a trusted server-side request ID.

  const requestId = randomUUID();

  // Store the ID for downstream middleware.

  res.locals.requestId = requestId;

  // Include the ID in the HTTP response.

  res.setHeader(
    securityConfig.requestId.headerName,
    requestId,
  );

  next();
};
