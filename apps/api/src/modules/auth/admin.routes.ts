import { Router } from "express";
import { z } from "zod";

import { AppError } from "../../errors/app.error.js";

import {
  authRateLimiter,
} from "../../middlewares/rate-limit.middleware.js";

import {
  sendSuccess,
} from "../../utils/api-response.js";

import {
  catalogRoutes,
} from "../content/catalog.js";

import {
  dashboardRoutes,
} from "../content/dashboard.js";

import {
  publicContentRoutes,
} from "../content/public.routes.js";

import {
  pageRoutes,
  publishedPages,
} from "../pages/routes.js";

import {
  newsRoutes,
} from "../news/news.routes.js";

import {
  publicNewsRoutes,
} from "../news/news.public.routes.js";

import {
  mediaRoutes,
} from "../media/media.routes.js";

import {
  publicContactRoutes,
  contactManagementRoutes,
  leadRoutes,
} from "../leads/contact.routes.js";

import { principal } from "./authorization.js";
import { csrfProtection } from "./csrf.js";
import { allowed } from "./permissions.js";
import { atomic } from "./session.repository.js";

import type {
  Request,
  RequestHandler,
} from "express";

import type {
  disposableMfa,
} from "./mfa.service.js";

import type {
  Principal,
} from "./permissions.js";

import type {
  SessionCookie,
} from "./session.cookie.js";

import type {
  SessionService,
} from "./session.service.js";

/* =========================================================
   AUTHENTICATION ERROR
========================================================= */

function denied() {
  return new AppError("Authentication required.", {
    statusCode: 401,
    code: "AUTHENTICATION_REQUIRED",
  });
}

/* =========================================================
   RESOURCE PERMISSION MIDDLEWARE
========================================================= */

export function requirePermission(
  key: string,

  resolve: (
    req: Request,
    actor: Principal,
  ) => Promise<Parameters<typeof allowed>[2]>,
): RequestHandler {
  return async (req, res, next) => {
    const actor: Principal | undefined =
      res.locals.actor;

    if (
      !actor ||
      !allowed(
        actor,
        key,
        await resolve(req, actor),
      )
    ) {
      throw new AppError("Access denied.", {
        statusCode: 403,
        code: "INSUFFICIENT_PERMISSIONS",
      });
    }

    next();
  };
}

/* =========================================================
   ADMIN ROUTER
========================================================= */

export function adminRouter(
  mfa: ReturnType<typeof disposableMfa>,

  sessions: Pick<
    SessionService,
    "validate" | "list" | "revoke"
  >,

  cookie: SessionCookie,

  origin: string,

  content?: Router,
): Router {
  const router = Router();

  const production =
    process.env.NODE_ENV === "production";

  /* -----------------------------------------------------
     PRINCIPAL RESOLUTION
  ----------------------------------------------------- */

  const identify = (token: string) =>
    atomic((transaction) =>
      principal(token, transaction),
    );

  /* -----------------------------------------------------
     DISTRIBUTED CSRF PROTECTION
  ----------------------------------------------------- */

  const csrf = csrfProtection(
    origin,

    cookie,

    async (token) =>
      Boolean(await identify(token)),
  );

  /* -----------------------------------------------------
     AUTHENTICATION CACHE POLICY
  ----------------------------------------------------- */

  router.use((_req, res, next) => {
    res.setHeader(
      "Cache-Control",
      "no-store",
    );

    next();
  });

  /* -----------------------------------------------------
     CSRF TOKEN BOOTSTRAP
  ----------------------------------------------------- */

  router.get(
    "/csrf",
    csrf.issue,
  );

  /* -----------------------------------------------------
     ADMIN LOGIN
  ----------------------------------------------------- */

  router.post(
    "/login",

    authRateLimiter,

    csrf.protect("pre"),

    async (req, res) => {
      const browser = csrf.browser(
        req.headers.cookie,
      );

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

      sendSuccess(
        res,
        pending,
        undefined,
        202,
      );
    },
  );

  /* -----------------------------------------------------
     MFA ENROLLMENT AND VERIFICATION
  ----------------------------------------------------- */

  for (
    const method of [
      "enroll",
      "totp",
      "recovery",
    ] as const
  ) {
    router.post(
      "/mfa/" + method,

      authRateLimiter,

      csrf.protect("pre"),

      async (req, res) => {
        if (
          production &&
          method === "enroll"
        ) {
          throw denied();
        }

        const browser = csrf.browser(
          req.headers.cookie,
        );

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

        /* -------------------------------------------------
           RETIRE PRE-AUTHENTICATION STATE
        ------------------------------------------------- */

        try {
          const retired =
            await csrf.retire(browser);

          if (!retired) {
            throw new AppError(
              "Request denied.",
              {
                statusCode: 403,
                code: "CSRF_VALIDATION_FAILED",
              },
            );
          }
        } catch (error) {
          await sessions.revoke(
            result.issued.token,

            "current",

            res.locals.requestId,
          );

          throw error;
        }

        /* -------------------------------------------------
           ISSUE AUTHENTICATED SESSION COOKIE
        ------------------------------------------------- */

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

  /* -----------------------------------------------------
     AUTHENTICATED SESSION MIDDLEWARE
  ----------------------------------------------------- */

  const authenticate: RequestHandler =
    async (req, res, next) => {
      const token = cookie.read(
        req.headers.cookie,
      );

      if (!token) {
        throw denied();
      }

      const session = await sessions.validate(
        token,

        {
          refresh: !production,
        },
      );

      if (!session) {
        throw denied();
      }

      const actor = await identify(token);

      if (!actor) {
        throw denied();
      }

      res.locals.actor = actor;

      res.locals.currentSessionId =
        session.id;

      // Production passive requests must not
      // renew authenticated sessions.

      if (!production) {
        cookie.write(
          res,
          token,
          session,
        );
      }

      next();
    };

  /* =======================================================
     CMS CONTENT ROUTES
  ======================================================= */

  if (content) {
    /* ---------------------------------------------------
       ADMIN BUSINESS CONTENT CATALOG
    --------------------------------------------------- */

    content.use(
      "/admin/catalog",

      catalogRoutes(
        authenticate,
        csrf.protect("session"),
        cookie,
      ),
    );

    /* ---------------------------------------------------
       ADMIN DASHBOARD
    --------------------------------------------------- */

    content.use(
      "/admin/dashboard",

      dashboardRoutes(authenticate),
    );

    /* ---------------------------------------------------
       ADMIN PAGE MANAGEMENT
    --------------------------------------------------- */

    content.use(
      "/admin/pages",

      pageRoutes(
        authenticate,
        csrf.protect("session"),
        cookie,
      ),
    );

    /* ---------------------------------------------------
       ADMIN NEWS MANAGEMENT
    --------------------------------------------------- */

    content.use(
      "/admin/news",

      newsRoutes(
        authenticate,
        csrf.protect("session"),
        cookie,
      ),
    );

    /* ---------------------------------------------------
       ADMIN MEDIA LIBRARY
    --------------------------------------------------- */

    content.use(
      "/admin/media",

      mediaRoutes(
        authenticate,
        csrf.protect("session"),
      ),
    );

    /* ---------------------------------------------------
       ADMIN CONTACT FORM MANAGEMENT
    --------------------------------------------------- */

    content.use(
      "/admin/forms/contact",

      contactManagementRoutes(
        authenticate,
        csrf.protect("session"),
        cookie,
      ),
    );

    /* ---------------------------------------------------
       ADMIN LEADS AND CRM
    --------------------------------------------------- */

    content.use(
      "/admin/leads",

      leadRoutes(
        authenticate,
        cookie,
      ),
    );

    /* ---------------------------------------------------
       PUBLIC CONTACT FORM
    --------------------------------------------------- */

    content.use(
      "/public/contact",

      publicContactRoutes(origin),
    );

    /* ---------------------------------------------------
       PUBLIC PAGES
    --------------------------------------------------- */

    content.use(
      "/public/pages",

      publishedPages,
    );

    /* ---------------------------------------------------
       PUBLIC NEWS
    --------------------------------------------------- */

    content.use(
      "/public/news",

      publicNewsRoutes(),
    );

    /* ---------------------------------------------------
       PUBLIC CONTENT CATALOG
    --------------------------------------------------- */

    content.use(
      "/public",

      publicContentRoutes(),
    );
  }

  /* =======================================================
     ACCOUNT AND SESSION MANAGEMENT
  ======================================================= */

  const current = (req: Request) =>
    cookie.read(req.headers.cookie) ?? "";

  /* -----------------------------------------------------
     CURRENT AUTHENTICATED PRINCIPAL
  ----------------------------------------------------- */

  router.get(
    "/me",

    authenticate,

    (_req, res) =>
      sendSuccess(
        res,
        res.locals.actor,
      ),
  );

  /* -----------------------------------------------------
     EXPLICIT SESSION RENEWAL
  ----------------------------------------------------- */

  router.post(
    "/refresh",

    csrf.protect("session"),

    async (req, res) => {
      const input = z
        .strictObject({})
        .safeParse(req.body);

      if (!input.success) {
        throw new AppError(
          "Invalid request.",
          {
            statusCode: 400,
            code: "VALIDATION_ERROR",
          },
        );
      }

      const token = current(req);

      if (!token) {
        throw denied();
      }

      const actor = await identify(token);

      if (!actor) {
        throw denied();
      }

      const session = await sessions.validate(
        token,

        {
          refresh: true,
        },
      );

      if (!session) {
        throw denied();
      }

      const verified = await identify(token);

      if (!verified) {
        throw denied();
      }

      cookie.write(
        res,
        token,
        session,
      );

      sendSuccess(
        res,
        verified,
      );
    },
  );

  /* -----------------------------------------------------
     LIST OWN SESSIONS
  ----------------------------------------------------- */

  router.get(
    "/sessions",

    authenticate,

    async (req, res) => {
      const records = await sessions.list(
        current(req),
      );

      if (!records) {
        throw denied();
      }

      sendSuccess(
        res,

        records.map((record) => ({
          ...record,

          current:
            record.id ===
            res.locals.currentSessionId,
        })),
      );
    },
  );

  /* -----------------------------------------------------
     LOGOUT CURRENT OR ALL SESSIONS
  ----------------------------------------------------- */

  for (
    const scope of [
      "all",
      "current",
    ] as const
  ) {
    router.post(
      scope === "all"
        ? "/logout-all"
        : "/logout",

      csrf.protect("session"),

      async (req, res) => {
        await sessions.revoke(
          current(req),

          scope,

          res.locals.requestId,
        );

        cookie.clear(res);

        sendSuccess(
          res,
          null,
        );
      },
    );
  }

  /* -----------------------------------------------------
     REVOKE AN OWNED SESSION
  ----------------------------------------------------- */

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

      const active = await sessions.validate(
        current(req),

        {
          refresh: !production,
        },
      );

      if (!active) {
        throw denied();
      }

      await sessions.revoke(
        current(req),

        {
          ownedId: ownedId.data,
        },

        res.locals.requestId,
      );

      if (active.id === ownedId.data) {
        cookie.clear(res);
      }

      sendSuccess(
        res,
        null,
      );
    },
  );

  /* -----------------------------------------------------
     REGENERATE MFA RECOVERY CODES
  ----------------------------------------------------- */

  router.post(
    "/mfa/regenerate",

    authRateLimiter,

    csrf.protect("session"),

    async (req, res) => {
      const input = z
        .strictObject({
          code: z
            .string()
            .regex(/^\d{6}$/),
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