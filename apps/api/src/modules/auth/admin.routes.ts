import { Router } from "express";
import { z } from "zod";

import { AppError } from "../../errors/app.error.js";
import { authRateLimiter } from "../../middlewares/rate-limit.middleware.js";
import { sendSuccess } from "../../utils/api-response.js";

import { catalogRoutes } from "../content/catalog.js";
import { dashboardRoutes } from "../content/dashboard.js";
import { publicContentRoutes } from "../content/public.routes.js";
import { pageRoutes, publishedPages } from "../pages/routes.js";

import { principal } from "./authorization.js";
import { csrfProtection } from "./csrf.js";
import { allowed } from "./permissions.js";
import { atomic } from "./session.repository.js";

import type { Request, RequestHandler } from "express";
import type { disposableMfa } from "./mfa.service.js";
import type { Principal } from "./permissions.js";
import type { SessionCookie } from "./session.cookie.js";
import type { SessionService } from "./session.service.js";

function denied() {
  return new AppError("Authentication required.", {
    statusCode: 401,
    code: "AUTHENTICATION_REQUIRED",
  });
}

export function requirePermission(
  key: string,
  resolve: (
    req: Request,
    actor: Principal,
  ) => Promise<Parameters<typeof allowed>[2]>,
): RequestHandler {
  return async (req, res, next) => {
    const actor: Principal | undefined = res.locals.actor;

    if (!actor || !allowed(actor, key, await resolve(req, actor))) {
      throw new AppError("Access denied.", {
        statusCode: 403,
        code: "INSUFFICIENT_PERMISSIONS",
      });
    }

    next();
  };
}

export function adminRouter(
  mfa: ReturnType<typeof disposableMfa>,
  sessions: Pick<SessionService, "validate" | "list" | "revoke">,
  cookie: SessionCookie,
  origin: string,
  content?: Router,
): Router {
  const router = Router();

  const identify = (token: string) =>
    atomic((transaction) => principal(token, transaction));

  const csrf = csrfProtection(origin, cookie, async (token) =>
    Boolean(await identify(token)),
  );

  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/csrf", csrf.issue);

  router.post(
    "/login",
    authRateLimiter,
    csrf.protect("pre"),
    async (req, res) => {
      const browser = csrf.browser(req.headers.cookie);

      if (!browser) {
        throw denied();
      }

      const pending = await mfa.begin(
        req.body,
        browser,
        res.locals.requestId,
      );

      if (!pending) {
        throw denied();
      }

      sendSuccess(res, pending, undefined, 202);
    },
  );

  for (const method of ["enroll", "totp", "recovery"] as const) {
    router.post(
      "/mfa/" + method,
      authRateLimiter,
      csrf.protect("pre"),
      async (req, res) => {
        const browser = csrf.browser(req.headers.cookie);

        if (!browser) {
          throw denied();
        }

        const result = await mfa.finish(
          req.body,
          browser,
          method,
          res.locals.requestId,
        );

        if (!result) {
          throw denied();
        }

        csrf.retire(browser);
        csrf.clear(res);

        cookie.write(
          res,
          result.issued.token,
          result.issued,
        );

        sendSuccess(res, {
          recoveryCodes: result.codes,
        });
      },
    );
  }

  const authenticate: RequestHandler = async (
    req,
    res,
    next,
  ) => {
    const token = cookie.read(req.headers.cookie);

    if (!token) {
      throw denied();
    }

    const session = await sessions.validate(token);

    const actor = session && (await identify(token));

    if (!actor) {
      throw denied();
    }

    res.locals.actor = actor;
    res.locals.currentSessionId = session.id;

    cookie.write(res, token, session);

    next();
  };

  if (content) {
    content.use(
      "/admin/catalog",
      catalogRoutes(
        authenticate,
        csrf.protect("session"),
        cookie,
      ),
    );

    content.use(
      "/admin/dashboard",
      dashboardRoutes(authenticate),
    );

    content.use(
      "/admin/pages",
      pageRoutes(
        authenticate,
        csrf.protect("session"),
        cookie,
      ),
    );

    content.use("/public/pages", publishedPages);

    content.use("/public", publicContentRoutes());
  }

  const current = (req: Request) =>
    cookie.read(req.headers.cookie) ?? "";

  router.get("/me", authenticate, (_req, res) =>
    sendSuccess(res, res.locals.actor),
  );

  router.get("/sessions", authenticate, async (req, res) => {
    const records = await sessions.list(current(req));

    if (!records) {
      throw denied();
    }

    sendSuccess(
      res,
      records.map((record) => ({
        ...record,
        current: record.id === res.locals.currentSessionId,
      })),
    );
  });

  for (const scope of ["all", "current"] as const) {
    router.post(
      scope === "all" ? "/logout-all" : "/logout",
      csrf.protect("session"),
      async (req, res) => {
        await sessions.revoke(
          current(req),
          scope,
          res.locals.requestId,
        );

        cookie.clear(res);

        sendSuccess(res, null);
      },
    );
  }

  router.delete(
    "/sessions/:id",
    csrf.protect("session"),
    async (req, res) => {
      const ownedId = z
        .string()
        .regex(/^[a-f0-9]{24}$/)
        .safeParse(req.params.id);

      if (!ownedId.success) {
        throw denied();
      }

      const active = await sessions.validate(current(req));

      if (!active) {
        throw denied();
      }

      await sessions.revoke(
        current(req),
        { ownedId: ownedId.data },
        res.locals.requestId,
      );

      if (active.id === ownedId.data) {
        cookie.clear(res);
      }

      sendSuccess(res, null);
    },
  );

  router.post(
    "/mfa/regenerate",
    authRateLimiter,
    csrf.protect("session"),
    async (req, res) => {
      const input = z
        .strictObject({
          code: z.string().regex(/^\d{6}$/),
        })
        .safeParse(req.body);

      if (!input.success) {
        throw denied();
      }

      const codes = await mfa.regenerate(
        current(req),
        input.data.code,
        res.locals.requestId,
      );

      if (!codes) {
        throw denied();
      }

      cookie.clear(res);

      sendSuccess(res, {
        recoveryCodes: codes,
      });
    },
  );

  return router;
}