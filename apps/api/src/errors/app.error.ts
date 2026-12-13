
import { HTTP_STATUS } from "../constants/app.constants.js";

import {
  ERROR_CODES,
  type ErrorCode,
} from "../constants/error.constants.js";

import type {
  ApiValidationError,
} from "../types/api-response.types.js";

// ==========================================
// APP ERROR OPTIONS
// ==========================================

export interface AppErrorOptions {
  statusCode?: number;
  code?: ErrorCode;
  details?: ApiValidationError[];
  isOperational?: boolean;
  cause?: unknown;
}

// ==========================================
// CUSTOM APPLICATION ERROR
// ==========================================

export class AppError extends Error {
  public readonly statusCode: number;

  public readonly code: ErrorCode;

  public readonly details?: ApiValidationError[];

  public readonly isOperational: boolean;

  constructor(
    message: string,
    options: AppErrorOptions = {},
  ) {
    super(message, { cause: options.cause });

    this.name = "AppError";

    const statusCode =
      options.statusCode ??
      HTTP_STATUS.INTERNAL_SERVER_ERROR;

    if (
      !Number.isInteger(statusCode) ||
      statusCode < 400 ||
      statusCode > 599
    ) {
      throw new RangeError("Invalid HTTP error status code.");
    }

    this.statusCode = statusCode;

    this.code =
      options.code ??
      ERROR_CODES.INTERNAL_SERVER_ERROR;

    this.details = options.details;

    this.isOperational =
      options.isOperational ?? statusCode < 500;

    Error.captureStackTrace(this, AppError);
  }
}
