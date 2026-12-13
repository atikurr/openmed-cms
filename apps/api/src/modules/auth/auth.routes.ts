import { Router } from "express";

import { authRateLimiter } from "../../middlewares/rate-limit.middleware.js";

import { loginController } from "./auth.controller.js";

// Deliberately excluded from the application router and OpenAPI.
export function createAuthRouter(): Router {
  return Router().post("/login", authRateLimiter, loginController);
}
