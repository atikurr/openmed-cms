import { ERROR_CODES } from "../../constants/error.constants.js";
import { AppError } from "../../errors/app.error.js";

import type { SessionCookie } from "./session.cookie.js";
import type { SessionService } from "./session.service.js";
import type { RequestHandler } from "express";

// Isolated contract testing only. This supplies no administrative authority.
export function sessionMiddleware(
  service: Pick<SessionService, "validate">,
  cookie: SessionCookie,
): RequestHandler {
  return async (req, res, next) => {
    const token = cookie.read(req.headers.cookie);
    const session = token ? await service.validate(token) : null;
    if (!session || !token) {
      throw new AppError("Authentication required.", {
        statusCode: 401,
        code: ERROR_CODES.AUTHENTICATION_REQUIRED,
      });
    }
    res.locals.session = session;
    res.setHeader("Cache-Control", "no-store");
    cookie.write(res, token, session);
    next();
  };
}
