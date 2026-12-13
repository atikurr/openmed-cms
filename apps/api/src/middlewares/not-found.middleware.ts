
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { HTTP_STATUS } from "../constants/app.constants.js";

import { ERROR_CODES } from "../constants/error.constants.js";

import { AppError } from "../errors/app.error.js";

// ==========================================
// NOT FOUND MIDDLEWARE
// ==========================================

export const notFoundMiddleware = (
  _req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  next(
    new AppError(
      "The requested resource was not found.",
      {
        statusCode: HTTP_STATUS.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        isOperational: true,
      },
    ),
  );
};
