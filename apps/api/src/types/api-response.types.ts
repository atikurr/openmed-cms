
/**
 * Standard API response types for OpenMed CMS.
 *
 * These types define a consistent response contract
 * across all API modules.
 */

// ==========================================
// SUCCESS RESPONSE
// ==========================================

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

// ==========================================
// VALIDATION ERROR DETAILS
// ==========================================

export interface ApiValidationError {
  field: string;
  message: string;
}

// ==========================================
// ERROR RESPONSE
// ==========================================

export interface ApiErrorResponse {
  success: false;

  error: {
    code: string;
    message: string;
    details?: ApiValidationError[];
  };
}

// ==========================================
// PAGINATION METADATA
// ==========================================

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

// ==========================================
// PAGINATED RESPONSE
// ==========================================

export interface ApiPaginatedResponse<T>
  extends ApiSuccessResponse<T[]> {
  pagination: PaginationMeta;
}

// ==========================================
// GENERIC API RESPONSE
// ==========================================

export type ApiResponse<T> =
  | ApiSuccessResponse<T>
  | ApiErrorResponse;
