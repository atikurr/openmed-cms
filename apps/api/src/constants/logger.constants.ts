import { API_ENDPOINTS, API_PREFIX, DOC_PATHS } from "./api.constants.js";

export const LOG_LEVELS = [
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "silent",
] as const;

export const LOG_ROUTES = new Set<string>([
  API_ENDPOINTS.HEALTH,
  API_ENDPOINTS.READINESS,
  ...Object.values(DOC_PATHS).map((path) => API_PREFIX + path),
]);

export const LOG_MESSAGES = new Set([
  "HTTP completed",
  "HTTP failed",
  "HTTP aborted",
  "Application error",
  "Database connecting",
  "Database connected",
  "Database connected and verified",
  "Database connection failed",
  "Database disconnected",
  "Database connection cleanup failed",
  "Database disconnection failed",
  "Server listening",
  "Server listen failed",
  "Startup failed",
  "Shutdown started",
  "Shutdown timed out",
  "HTTP server closed",
  "Shutdown complete",
  "Shutdown failed",
]);
