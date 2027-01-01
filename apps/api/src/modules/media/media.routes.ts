
import express, { Router } from "express";

import { z } from "zod";

import { requireCloudinaryUploadConfig } from "../../config/cloudinary.config.js";

import { AppError } from "../../errors/app.error.js";

import { mediaUploadRateLimiter } from "../../middlewares/rate-limit.middleware.js";

import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../utils/api-response.js";

import { createPaginationMeta } from "../../utils/pagination.js";

import {
  adminMediaListQuery,
  adminMediaParams,
  adminMediaUpdateInput,
  listAdminMedia,
  listPendingAdminMedia,
  requireMediaAccess,
  uploadAdminMedia,
  updateAdminMedia,
  recoverAdminMedia,
} from "./media.admin.service.js";

import { MEDIA_UPLOAD_LIMITS } from "./media.upload.service.js";

import type { RequestHandler } from "express";

/* =========================================================
   REQUEST VALIDATION
========================================================= */

function parseInput<T>(
  schema: z.ZodType<T>,

  input: unknown,
): T {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new AppError("Invalid media request.", {
      statusCode: 422,

      code: "VALIDATION_ERROR",
    });
  }

  return parsed.data;
}

const emptyInput = z.strictObject({});

/* =========================================================
   SUPPORTED IMAGE CONTENT TYPES
========================================================= */

const imageTypes = [
  "image/jpeg",

  "image/png",

  "image/webp",
];

/* =========================================================
   MEDIA UPLOAD REQUEST GUARD
========================================================= */

const requireUpload: RequestHandler = (
  req,
  res,
  next,
) => {
  requireMediaAccess(
    res.locals.actor,

    "upload",
  );

  if (!req.is(imageTypes)) {
    throw new AppError(
      "Unsupported image content type.",
      {
        statusCode: 415,

        code: "UNSUPPORTED_MEDIA_TYPE",
      },
    );
  }

  parseInput(
    emptyInput,

    req.query,
  );

  requireCloudinaryUploadConfig();

  next();
};

/* =========================================================
   MEDIA RECOVERY REQUEST GUARD
========================================================= */

const requireRecovery: RequestHandler = (
  req,
  res,
  next,
) => {
  requireMediaAccess(
    res.locals.actor,

    "recover",
  );

  parseInput(
    adminMediaParams,

    req.params,
  );

  parseInput(
    emptyInput,

    req.query,
  );

  parseInput(
    emptyInput,

    req.body === undefined ? {} : req.body,
  );

  next();
};

/* =========================================================
   BOUNDED RAW IMAGE PARSER
========================================================= */

const imageBody = express.raw({
  type: imageTypes,

  limit: MEDIA_UPLOAD_LIMITS.maxBytes,

  inflate: false,
});

/* =========================================================
   ADMIN MEDIA ROUTER
========================================================= */

export function mediaRoutes(
  authenticate: RequestHandler,

  csrf: RequestHandler,
): Router {
  const router = Router();

  /* -----------------------------------------------------
     ADMIN RESPONSE CACHE POLICY
  ----------------------------------------------------- */

  router.use((_req, res, next) => {
    res.setHeader(
      "Cache-Control",

      "no-store",
    );

    next();
  });

  /* -----------------------------------------------------
     REQUIRE AUTHENTICATED ADMIN SESSION
  ----------------------------------------------------- */

  router.use(authenticate);

  /* =====================================================
     GET /admin/media

     List ready public images.
  ===================================================== */

  router.get(
    "/",

    async (req, res) => {
      const actor = requireMediaAccess(
        res.locals.actor,

        "read",
      );

      const query = parseInput(
        adminMediaListQuery,

        req.query,
      );

      const result = await listAdminMedia(
        actor,

        query,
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
    },
  );

  /* =====================================================
     GET /admin/media/pending

     List recoverable pending uploads.
  ===================================================== */

  router.get(
    "/pending",

    async (req, res) => {
      const actor = requireMediaAccess(
        res.locals.actor,

        "recover",
      );

      const query = parseInput(
        adminMediaListQuery,

        req.query,
      );

      const result = await listPendingAdminMedia(
        actor,

        query,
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
    },
  );

  /* =====================================================
     POST /admin/media/upload

     Upload and register a new public image.
  ===================================================== */

  router.post(
    "/upload",

    csrf,

    requireUpload,

    mediaUploadRateLimiter,

    imageBody,

    async (req, res) => {
      const actor = requireMediaAccess(
        res.locals.actor,

        "upload",
      );

      const mime = req.is(imageTypes);

      if (
        !mime ||
        !Buffer.isBuffer(req.body)
      ) {
        throw new AppError(
          "Invalid image file.",
          {
            statusCode: 422,

            code: "VALIDATION_ERROR",
          },
        );
      }

      const result = await uploadAdminMedia(
        actor,

        req.body,

        mime,

        res.locals.requestId,
      );

      sendCreated(
        res,

        result,
      );
    },
  );

  /* =====================================================
     PATCH /admin/media/:id

     Update alt text and caption without replacing
     the original provider asset.
  ===================================================== */

  router.patch(
    "/:id",

    csrf,

    async (req, res) => {
      const actor = requireMediaAccess(
        res.locals.actor,

        "edit",
      );

      const { id } = parseInput(
        adminMediaParams,

        req.params,
      );

      parseInput(
        emptyInput,

        req.query,
      );

      const input = parseInput(
        adminMediaUpdateInput,

        req.body,
      );

      const result = await updateAdminMedia(
        actor,

        id,

        input,

        res.locals.requestId,
      );

      sendSuccess(
        res,

        result,
      );
    },
  );

  /* =====================================================
     POST /admin/media/:id/recover

     Recover an existing provider asset without
     uploading the same file again.
  ===================================================== */

  router.post(
    "/:id/recover",

    csrf,

    requireRecovery,

    mediaUploadRateLimiter,

    async (req, res) => {
      const actor = requireMediaAccess(
        res.locals.actor,

        "recover",
      );

      const { id } = parseInput(
        adminMediaParams,

        req.params,
      );

      const result = await recoverAdminMedia(
        actor,

        id,

        res.locals.requestId,
      );

      sendSuccess(
        res,

        result,
      );
    },
  );

  return router;
}
