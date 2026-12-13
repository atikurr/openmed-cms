import { randomUUID } from "node:crypto";

import { securityConfig } from "../config/security.js";

import type { RequestHandler } from "express";

export const requestIdMiddleware: RequestHandler = (_req, res, next): void => {
  // Generate a trusted server-side request ID.

  const requestId = randomUUID();

  // Store the ID for downstream middleware.

  res.locals.requestId = requestId;

  // Include the ID in the HTTP response.

  res.setHeader(securityConfig.requestId.headerName, requestId);

  next();
};
