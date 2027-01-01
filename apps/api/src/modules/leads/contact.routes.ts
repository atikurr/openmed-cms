import { Router, type RequestHandler } from "express";
import { z } from "zod";

import { AppError } from "../../errors/app.error.js";

import {
  publicFormRateLimiter,
} from "../../middlewares/rate-limit.middleware.js";

import {
  sendSuccess,
  sendPaginated,
} from "../../utils/api-response.js";

import {
  createPaginationMeta,
} from "../../utils/pagination.js";

import type {
  SessionCookie,
} from "../auth/session.cookie.js";

import {
  getPublicContactForm,
  initializeContactForm,
  submitContact,
} from "./contact.service.js";

import {
  adminLeadQuery,
  adminLeadParams,
  listAdminLeads,
  getAdminLead,
} from "./lead.admin.service.js";

/* =========================================================
   VALIDATION
========================================================= */

function parse<T>(
  schema: z.ZodType<T>,
  input: unknown,
): T {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError("Invalid request.", {
      statusCode: 422,
      code: "VALIDATION_ERROR",
    });
  }

  return result.data;
}

/* =========================================================
   RESPONSE CACHE PROTECTION
========================================================= */

const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  next();
};

/* =========================================================
   TRUSTED PUBLIC FORM ORIGIN
========================================================= */

function trustedOrigin(origin: string): RequestHandler {
  return (req, _res, next) => {
    if (req.get("Origin") !== origin) {
      throw new AppError("Request denied.", {
        statusCode: 403,
        code: "FORBIDDEN",
      });
    }

    next();
  };
}

/* =========================================================
   PUBLIC CONTACT ROUTER
========================================================= */

export function publicContactRoutes(
  origin: string,
): Router {
  const router = Router();

  router.use(noStore);

  router.get("/", async (_req, res) => {
    const result = await getPublicContactForm();

    sendSuccess(res, result);
  });

  router.post(
    "/",

    trustedOrigin(origin),

    publicFormRateLimiter,

    async (req, res) => {
      const result = await submitContact(req.body);

      sendSuccess(
        res,
        result,
        undefined,
        201,
      );
    },
  );

  return router;
}

/* =========================================================
   ADMIN CONTACT FORM MANAGEMENT
========================================================= */

export function contactManagementRoutes(
  authenticate: RequestHandler,
  protect: RequestHandler,
  cookie: SessionCookie,
): Router {
  const router = Router();

  router.use(noStore);

  router.use(authenticate);

  router.post(
    "/initialize",

    protect,

    async (req, res) => {
      parse(z.strictObject({}), req.body);

      const token =
        cookie.read(req.headers.cookie) ?? "";

      const result =
        await initializeContactForm(
          token,
          res.locals.requestId,
        );

      sendSuccess(res, result);
    },
  );

  return router;
}

/* =========================================================
   ADMIN LEADS ROUTER
========================================================= */

export function leadRoutes(
  authenticate: RequestHandler,
  cookie: SessionCookie,
): Router {
  const router = Router();

  router.use(noStore);

  router.use(authenticate);

  /* -----------------------------------------------------
     LIST AUTHORIZED LEADS
  ----------------------------------------------------- */

  router.get("/", async (req, res) => {
    const query = parse(
      adminLeadQuery,
      req.query,
    );

    const token =
      cookie.read(req.headers.cookie) ?? "";

    const result = await listAdminLeads(
      query,
      token,
    );

    sendPaginated(
      res,

      result.rows,

      createPaginationMeta(
        result.total,
        query.page,
        query.limit,
      ),
    );
  });

  /* -----------------------------------------------------
     GET AUTHORIZED LEAD
  ----------------------------------------------------- */

  router.get("/:id", async (req, res) => {
    const { id } = parse(
      adminLeadParams,
      req.params,
    );

    const token =
      cookie.read(req.headers.cookie) ?? "";

    const result = await getAdminLead(
      id,
      token,
    );

    sendSuccess(res, result);
  });

  return router;
}