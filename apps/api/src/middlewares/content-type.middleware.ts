
import type { RequestHandler } from "express";

import { AppError } from "../errors/app.error.js";

import { ERROR_CODES } from "../constants/error.constants.js";

// ==========================================
// CONTENT TYPE PROTECTION
// ==========================================

export const contentTypeMiddleware: RequestHandler = (
  req,
  _res,
  next,
): void => {
  const contentLength =
    req.headers["content-length"];

  const transferEncoding =
    req.headers["transfer-encoding"];

  const hasBody =
    transferEncoding !== undefined ||
    (
      contentLength !== undefined &&
      Number(contentLength) > 0
    );

  // Allow requests without a body.

  if (!hasBody) {
    next();
    return;
  }

  // Accept JSON request bodies only.

  if (req.is("application/json")) {
    next();
    return;
  }

  // Reject unsupported request content types.

  next(
    new AppError(
      "Only application/json request bodies are supported.",
      {
        statusCode: 415,

        code: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,

        isOperational: true,
      },
    ),
  );
};
