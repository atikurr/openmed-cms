
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { HTTP_STATUS } from "../constants/app.constants.js";
import { ERROR_CODES } from "../constants/error.constants.js";

import { AppError } from "../errors/app.error.js";
import { normalizeError } from "../errors/error-normalizer.js";

import { sendError } from "../utils/api-response.js";

// ==========================================
// REQUEST PARSER ERROR NORMALIZATION
// ==========================================

const normalizeRequestError = (
  error: unknown,
): AppError => {
  if (
    error instanceof Error &&
    "type" in error &&
    "status" in error
  ) {
    if (
      error.type === "entity.parse.failed" &&
      error.status === HTTP_STATUS.BAD_REQUEST
    ) {
      return new AppError("Invalid request.", {
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.BAD_REQUEST,
        isOperational: true,
        cause: error,
      });
    }

    if (
      error.type === "entity.too.large" &&
      error.status === HTTP_STATUS.PAYLOAD_TOO_LARGE
    ) {
      return new AppError("Request body is too large.", {
        statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        isOperational: true,
        cause: error,
      });
    }
  }

  return normalizeError(error);
};

// ==========================================
// GLOBAL ERROR MIDDLEWARE
// ==========================================

export const errorMiddleware = (
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const appError = normalizeRequestError(error);

  res.setHeader("Cache-Control", "no-store");

  if (
    !appError.isOperational ||
    appError.statusCode >= 500
  ) {
    console.error("Application error", {
      code: appError.code,
      statusCode: appError.statusCode,
      isOperational: appError.isOperational,
    });
  }

  if (!appError.isOperational) {
    sendError(
      res,
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      "An unexpected error occurred.",
    );

    return;
  }

  sendError(
    res,
    appError.statusCode,
    appError.code,
    appError.statusCode >= 500
      ? "Service is temporarily unavailable."
      : appError.message,
    appError.statusCode < 500
      ? appError.details
      : undefined,
  );
};
