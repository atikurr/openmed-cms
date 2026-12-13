
import type { RequestHandler } from "express";

import type { ZodType } from "zod";

import { HTTP_STATUS } from "../constants/app.constants.js";

import { ERROR_CODES } from "../constants/error.constants.js";

import { AppError } from "../errors/app.error.js";

import type {
  ApiValidationError,
} from "../types/api-response.types.js";

import type {
  RequestValidationSchema,
  ValidatedRequestData,
  ValidationSource,
} from "../types/validation.types.js";

// ==========================================
// VALIDATE REQUEST SOURCE
// ==========================================

const validateSource = async (
  schema: ZodType,
  value: unknown,
  source: ValidationSource,
  errors: ApiValidationError[],
): Promise<unknown> => {
  const result = await schema.safeParseAsync(value);

  if (result.success) {
    return result.data;
  }

  for (const issue of result.error.issues) {
    const path = issue.path
      .map(String)
      .join(".");

    errors.push({
      field: path
        ? `${source}.${path}`
        : source,

      message: "Invalid field value.",
    });
  }

  return undefined;
};

// ==========================================
// REQUEST VALIDATION MIDDLEWARE FACTORY
// ==========================================

export const validate = (
  schemas: RequestValidationSchema,
): RequestHandler => {
  return async (req, res, next): Promise<void> => {
    try {
      const errors: ApiValidationError[] = [];

      const validated: ValidatedRequestData = {};

      // Validate route parameters.

      if (schemas.params) {
        validated.params = await validateSource(
          schemas.params,
          req.params,
          "params",
          errors,
        );
      }

      // Validate query parameters.

      if (schemas.query) {
        validated.query = await validateSource(
          schemas.query,
          req.query,
          "query",
          errors,
        );
      }

      // Validate request body.

      if (schemas.body) {
        validated.body = await validateSource(
          schemas.body,
          req.body,
          "body",
          errors,
        );
      }

      // Reject invalid requests.

      if (errors.length > 0) {
        next(
          new AppError(
            "Request validation failed.",
            {
              statusCode:
                HTTP_STATUS.UNPROCESSABLE_ENTITY,

              code: ERROR_CODES.VALIDATION_ERROR,

              details: errors,

              isOperational: true,
            },
          ),
        );

        return;
      }

      // Store validated data separately.

      res.locals.validated = validated;

      next();
    } catch (error) {
      next(error);
    }
  };
};
