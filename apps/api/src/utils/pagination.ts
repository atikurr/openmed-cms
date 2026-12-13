
import { PAGINATION_CONSTANTS } from "../constants/pagination.constants.js";

import type { PaginationMeta } from "../types/api-response.types.js";

// ==========================================
// PAGINATION TYPES
// ==========================================

export interface PaginationOptions {
  page: number;
  limit: number;
  skip: number;
}

// ==========================================
// NORMALIZE POSITIVE INTEGER
// ==========================================

const normalizePositiveInteger = (
  value: unknown,
  fallback: number,
  maximum: number,
): number => {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return fallback;
  }

  if (
    typeof value === "string" &&
    !/^\d+$/.test(value)
  ) {
    return fallback;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1
  ) {
    return fallback;
  }

  return Math.min(parsed, maximum);
};

// ==========================================
// GET PAGINATION OPTIONS
// ==========================================

export const getPaginationOptions = (
  page?: unknown,
  limit?: unknown,
): PaginationOptions => {
  const normalizedPage = normalizePositiveInteger(
    page,
    PAGINATION_CONSTANTS.DEFAULT_PAGE,
    PAGINATION_CONSTANTS.MAX_PAGE,
  );

  const normalizedLimit = normalizePositiveInteger(
    limit,
    PAGINATION_CONSTANTS.DEFAULT_LIMIT,
    PAGINATION_CONSTANTS.MAX_LIMIT,
  );

  return {
    page: normalizedPage,
    limit: normalizedLimit,
    skip: (normalizedPage - 1) * normalizedLimit,
  };
};

// ==========================================
// CREATE PAGINATION METADATA
// ==========================================

export const createPaginationMeta = (
  total: number,
  page: number,
  limit: number,
): PaginationMeta => {
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new RangeError("Invalid total record count.");
  }

  const options = getPaginationOptions(page, limit);

  const totalPages = Math.ceil(
    total / options.limit,
  );

  return {
    page: options.page,
    limit: options.limit,
    total,
    totalPages,
    // Keep the true count, but never advertise an unreachable page.
    hasNextPage: options.page < Math.min(totalPages, PAGINATION_CONSTANTS.MAX_PAGE),
    hasPreviousPage:
      totalPages > 0 && options.page > 1,
  };
};
