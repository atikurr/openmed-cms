
import { logger } from "../config/logger.js";
import type { ErrorRequestHandler } from "express";

import { HTTP_STATUS } from "../constants/app.constants.js";

import { ERROR_CODES } from "../constants/error.constants.js";

import { AppError } from "../errors/app.error.js";

import { normalizeError } from "../errors/error-normalizer.js";

import { sendError } from "../utils/api-response.js";

// ==========================================
// REQUEST ERROR NORMALIZATION
// ==========================================

const normalizeRequestError = (
  error: unknown,
): AppError => {
  if (error instanceof Error) {
    const requestError = error as Error & {
      type?: string;
      status?: number;
    };

    switch (requestError.type) {
      case "entity.parse.failed":
      case "request.aborted":
      case "request.size.invalid":
        return new AppError("Invalid request.", {
          statusCode: HTTP_STATUS.BAD_REQUEST,
          code: ERROR_CODES.BAD_REQUEST,
          isOperational: true,
        });

      case "entity.too.large":
        return new AppError(
          "Request body is too large.",
          {
            statusCode:
              HTTP_STATUS.PAYLOAD_TOO_LARGE,

            code:
              ERROR_CODES.PAYLOAD_TOO_LARGE,

            isOperational: true,
          },
        );

      case "encoding.unsupported":
      case "charset.unsupported":
        return new AppError(
          "Unsupported request encoding or charset.",
          {
            statusCode:
              HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,

            code:
              ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,

            isOperational: true,
          },
        );
    }
  }

  return normalizeError(error);
};

// ==========================================
// GLOBAL ERROR MIDDLEWARE
// ==========================================

export const errorMiddleware: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
): void => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const appError =
    normalizeRequestError(error);

  res.setHeader(
    "Cache-Control",
    "no-store",
  );

  // Log safe error metadata only.

  if (
    !appError.isOperational ||
    appError.statusCode >= 500
  ) {
    logger.error({
      requestId: res.locals.requestId,

      code: appError.code,

      statusCode: appError.statusCode,

      isOperational: appError.isOperational,
    }, "Application error");
  }

  // Hide internal application errors.

  if (!appError.isOperational) {
    sendError(
      res,
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      "An unexpected error occurred.",
    );

    return;
  }

  // Hide sensitive server-side error details.

  if (appError.statusCode >= 500) {
    sendError(
      res,
      appError.statusCode,
      appError.code,
      "Service is temporarily unavailable.",
    );

    return;
  }

  // Return safe operational errors.

  sendError(
    res,
    appError.statusCode,
    appError.code,
    appError.message,
    appError.details,
  );
};
