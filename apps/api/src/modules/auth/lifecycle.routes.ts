import { Router } from "express";

import { ERROR_CODES } from "../../constants/error.constants.js";
import { AppError } from "../../errors/app.error.js";
import { passwordResetRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import { sendSuccess } from "../../utils/api-response.js";

import { forgotInput, resetInput } from "./reset.service.js";

import type { ResetService } from "./reset.service.js";
import type { SessionCookie } from "./session.cookie.js";
import type { SessionService } from "./session.service.js";
import type { RequestHandler } from "express";

function invalid() {
  return new AppError("Invalid request.", {
    statusCode: 400,
    code: ERROR_CODES.INVALID_REQUEST,
  });
}

// Never mount in the application until CSRF, MFA and authorization are approved.
export function lifecycleRouter(
  sessions: Pick<SessionService, "revoke">,
  cookie: SessionCookie,
  resets: ResetService,
): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  function logout(scope: "current" | "all"): RequestHandler {
    return async (req, res) => {
      const token = cookie.read(req.headers.cookie);
      if (token) await sessions.revoke(token, scope, res.locals.requestId);
      cookie.clear(res);
      sendSuccess(res, null, "Signed out.");
    };
  }
  router.post("/logout", logout("current"));
  router.post("/logout-all", logout("all"));

  router.post(
    "/forgot-password",
    passwordResetRateLimiter,
    async (req, res) => {
      const input = forgotInput.safeParse(req.body);
      if (!input.success) throw invalid();
      await resets.request(input.data, res.locals.requestId);
      sendSuccess(res, null, "If eligible, instructions will be sent.", 202);
    },
  );

  router.post("/reset-password", passwordResetRateLimiter, async (req, res) => {
    const input = resetInput.safeParse(req.body);
    if (
      !input.success ||
      !(await resets.consume(input.data, res.locals.requestId))
    )
      throw invalid();
    cookie.clear(res);
    sendSuccess(res, null, "Password changed.");
  });
  return router;
}
