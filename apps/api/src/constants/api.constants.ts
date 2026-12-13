
/**
 * Central API version and namespace configuration.
 *
 * All API modules must use these route constants
 * to maintain consistent routing across the application.
 */

export const API_VERSION = "v1" as const;

export const API_BASE_PATH = "/api" as const;

export const API_PREFIX =
  `${API_BASE_PATH}/${API_VERSION}` as const;

export const API_NAMESPACES = {
  PUBLIC: "/public",
  AUTH: "/auth",
  ADMIN: "/admin",
  WEBHOOKS: "/webhooks",
  HEALTH: "/health",
} as const;

export const API_ENDPOINTS = {
  PUBLIC: `${API_PREFIX}${API_NAMESPACES.PUBLIC}`,
  AUTH: `${API_PREFIX}${API_NAMESPACES.AUTH}`,
  ADMIN: `${API_PREFIX}${API_NAMESPACES.ADMIN}`,
  WEBHOOKS: `${API_PREFIX}${API_NAMESPACES.WEBHOOKS}`,
  HEALTH: `${API_PREFIX}${API_NAMESPACES.HEALTH}`,
  READINESS: `${API_PREFIX}${API_NAMESPACES.HEALTH}/ready`,
} as const;

export const DOC_PATHS = {
  UI: "/docs",
  SPEC: "/openapi.json",
  CSS: "/docs/swagger-ui.css",
  BUNDLE: "/docs/swagger-ui-bundle.js",
  INIT: "/docs/init.js",
} as const;

export type ApiNamespace =
  (typeof API_NAMESPACES)[keyof typeof API_NAMESPACES];
