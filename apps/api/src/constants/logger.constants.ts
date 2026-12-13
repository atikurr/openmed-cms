import { API_ENDPOINTS } from "./api.constants.js";

export const LOG_LEVELS = [
  "trace", "debug", "info", "warn", "error", "fatal", "silent",
] as const;

export const LOG_ROUTES = new Set<string>([
  API_ENDPOINTS.HEALTH,
  API_ENDPOINTS.READINESS,
]);

export const LOG_MESSAGES = new Set([
  "HTTP completed", "HTTP failed", "HTTP aborted", "Application error",
  "Database connecting", "Database connected", "Database connection failed",
  "Database disconnected", "Server listening", "Server listen failed",
  "Startup failed", "Shutdown started", "Shutdown timed out",
  "HTTP server closed", "Shutdown complete", "Shutdown failed",
]);
