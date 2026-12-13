
import {
  API_VERSION,
  API_PREFIX,
} from "./api.constants.js";

// ==========================================
// APPLICATION CONSTANTS
// ==========================================

export const APP_CONSTANTS = {
  NAME: "OpenMed Solutions",

  API_NAME: "OpenMed API",

  API_VERSION,

  API_PREFIX,

  SHUTDOWN_TIMEOUT_MS: 10_000,
} as const;

// ==========================================
// HTTP STATUS CODES
// ==========================================

export const HTTP_STATUS = {
  OK: 200,

  CREATED: 201,

  NO_CONTENT: 204,

  BAD_REQUEST: 400,

  UNAUTHORIZED: 401,

  FORBIDDEN: 403,

  NOT_FOUND: 404,

  CONFLICT: 409,

  PAYLOAD_TOO_LARGE: 413,

  UNSUPPORTED_MEDIA_TYPE: 415,

  UNPROCESSABLE_ENTITY: 422,

  TOO_MANY_REQUESTS: 429,

  INTERNAL_SERVER_ERROR: 500,

  SERVICE_UNAVAILABLE: 503,
} as const;
