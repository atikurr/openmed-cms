
import mongoose from "mongoose";
import { ZodError } from "zod";

import { HTTP_STATUS } from "../constants/app.constants.js";
import { ERROR_CODES } from "../constants/error.constants.js";

import type {
  ApiValidationError,
} from "../types/api-response.types.js";

import { AppError } from "./app.error.js";

// ==========================================
// NORMALIZE APPLICATION ERRORS
// ==========================================

export const normalizeError = (
  error: unknown,
): AppError => {
  // Existing application errors
  if (error instanceof AppError) {
    return error;
  }

  // Zod validation errors
  if (error instanceof ZodError) {
    const details: ApiValidationError[] =
      error.issues.map((issue) => ({
        field: issue.path.map(String).join(".") || "body",
        message: "Invalid field value.",
      }));

    return new AppError("Request validation failed.", {
      statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      code: ERROR_CODES.VALIDATION_ERROR,
      details,
      isOperational: true,
      cause: error,
    });
  }

  // Mongoose validation errors
  if (error instanceof mongoose.Error.ValidationError) {
    const details: ApiValidationError[] =
      Object.keys(error.errors).map((field) => ({
        field,
        message: "Invalid field value.",
      }));

    return new AppError("Data validation failed.", {
      statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      code: ERROR_CODES.VALIDATION_ERROR,
      details,
      isOperational: true,
      cause: error,
    });
  }

  // Mongoose casting errors
  if (error instanceof mongoose.Error.CastError) {
    return new AppError("Invalid resource identifier or value.", {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
      isOperational: true,
      cause: error,
    });
  }

  // MongoDB duplicate key errors
  if (
    error instanceof mongoose.mongo.MongoServerError &&
    error.code === 11000
  ) {
    return new AppError("A resource with this value already exists.", {
      statusCode: HTTP_STATUS.CONFLICT,
      code: ERROR_CODES.DUPLICATE_RESOURCE,
      isOperational: true,
      cause: error,
    });
  }

  // Database connection errors
  if (
    error instanceof mongoose.Error.MongooseServerSelectionError ||
    error instanceof mongoose.mongo.MongoNetworkError ||
    error instanceof mongoose.mongo.MongoServerSelectionError
  ) {
    return new AppError("Database service is temporarily unavailable.", {
      statusCode: HTTP_STATUS.SERVICE_UNAVAILABLE,
      code: ERROR_CODES.DATABASE_UNAVAILABLE,
      isOperational: true,
      cause: error,
    });
  }

  // Other MongoDB server errors
  if (error instanceof mongoose.mongo.MongoServerError) {
    return new AppError("An unexpected error occurred.", {
      statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.DATABASE_ERROR,
      isOperational: false,
      cause: error,
    });
  }

  // Unknown or unexpected errors
  return new AppError("An unexpected error occurred.", {
    statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code: ERROR_CODES.INTERNAL_SERVER_ERROR,
    isOperational: false,
    cause: error,
  });
};
