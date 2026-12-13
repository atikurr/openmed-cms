import { ERROR_CODES } from "../../constants/error.constants.js";
import { AppError } from "../../errors/app.error.js";

import { checkCredentials } from "./auth.service.js";

import type { RequestHandler } from "express";

export const loginController: RequestHandler = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const decision = await checkCredentials(req.body, res.locals.requestId);
  if (decision === "invalid") {
    throw new AppError("Invalid request.", {
      statusCode: 400,
      code: ERROR_CODES.INVALID_REQUEST,
    });
  }
  if (decision === "unavailable") {
    throw new AppError("Service unavailable.", {
      statusCode: 503,
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      isOperational: true,
    });
  }

  // Fail closed even in a test harness until session and MFA gates exist.
  throw new AppError("Invalid credentials.", {
    statusCode: 401,
    code: ERROR_CODES.INVALID_CREDENTIALS,
  });
};
