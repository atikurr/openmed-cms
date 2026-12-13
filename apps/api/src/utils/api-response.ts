
import type { Response } from "express";

import { HTTP_STATUS } from "../constants/app.constants.js";

import type {
  ApiSuccessResponse,
  ApiErrorResponse,
  ApiValidationError,
  ApiPaginatedResponse,
  PaginationMeta,
} from "../types/api-response.types.js";

// ==========================================
// SUCCESS RESPONSE
// ==========================================

export const sendSuccess = <T>(
  res: Response,
  data: T,
  message?: string,
  statusCode: number = HTTP_STATUS.OK,
): void => {
  const response: ApiSuccessResponse<T> = {
    success: true,
    data,
  };

  if (message !== undefined) {
    response.message = message;
  }

  res.status(statusCode).json(response);
};

// ==========================================
// CREATED RESPONSE
// ==========================================

export const sendCreated = <T>(
  res: Response,
  data: T,
  message?: string,
): void => {
  sendSuccess(
    res,
    data,
    message,
    HTTP_STATUS.CREATED,
  );
};

// ==========================================
// ERROR RESPONSE
// ==========================================

export const sendError = (
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: ApiValidationError[],
): void => {
  const response: ApiErrorResponse = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details && details.length > 0) {
    response.error.details = details;
  }

  res.status(statusCode).json(response);
};

// ==========================================
// PAGINATED RESPONSE
// ==========================================

export const sendPaginated = <T>(
  res: Response,
  data: T[],
  pagination: PaginationMeta,
  message?: string,
): void => {
  const response: ApiPaginatedResponse<T> = {
    success: true,
    data,
    pagination,
  };

  if (message !== undefined) {
    response.message = message;
  }

  res.status(HTTP_STATUS.OK).json(response);
};

// ==========================================
// NO CONTENT RESPONSE
// ==========================================

export const sendNoContent = (
  res: Response,
): void => {
  res.status(HTTP_STATUS.NO_CONTENT).end();
};
