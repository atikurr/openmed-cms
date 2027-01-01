
import {
  Router,
  type RequestHandler,
} from "express";

import { z } from "zod";

import { AppError } from "../../errors/app.error.js";

import {
  sendSuccess,
  sendCreated,
  sendPaginated,
} from "../../utils/api-response.js";

import {
  createPaginationMeta,
} from "../../utils/pagination.js";

import type {
  SessionCookie,
} from "../auth/session.cookie.js";

import {
  isPlainData,
} from "../shared/persistence.js";

import {
  requireNewsReader,
  requireNewsCreator,
  requireNewsAdministrator,
  requireNewsAssignmentAuthority,
} from "./news.policy.js";

import {
  newsParams,
  newsFilters,
  createNewsInput,
  updateNewsInput,
  assignNewsInput,
  initializeNewsInput,
  approveNewsInput,
  newsEmbargoInput,
  publishNewsInput,
  cancelNewsScheduleInput,
  unpublishNewsInput,
  deleteNewsInput,
} from "./news.validation.js";

import {
  listNews,
  getNews,
  getNewsReview,
  createNews,
  updateNews,
  executeNewsWorkflow,
  type NewsWorkflowCommand,
} from "./news.service.js";

/* =========================================================
   REQUEST VALIDATION
========================================================= */

function parse<T>(
  schema: z.ZodType<T>,
  input: unknown,
): T {
  if (!isPlainData(input)) {
    throw new AppError(
      "Invalid news request.",
      {
        statusCode: 422,

        code: "VALIDATION_ERROR",
      },
    );
  }

  const parsed =
    schema.safeParse(input);

  if (!parsed.success) {
    throw new AppError(
      "Invalid news request.",
      {
        statusCode: 422,

        code: "VALIDATION_ERROR",
      },
    );
  }

  return parsed.data;
}

/* =========================================================
   WORKFLOW COMMAND BUILDER
========================================================= */

type WorkflowBuilder = (
  id: string,
  body: unknown,
) => NewsWorkflowCommand;

/* =========================================================
   NEWS ADMIN ROUTER
========================================================= */

export function newsRoutes(
  authenticate: RequestHandler,
  protect: RequestHandler,
  cookie: SessionCookie,
): Router {
  const router = Router();

  /* -------------------------------------------------------
     CACHE PROTECTION
  ------------------------------------------------------- */

  router.use((_req, res, next) => {
    res.setHeader(
      "Cache-Control",
      "no-store",
    );

    next();
  });

  /* -------------------------------------------------------
     AUTHENTICATION
  ------------------------------------------------------- */

  router.use(authenticate);

  /* -------------------------------------------------------
     LIST NEWS
     GET /
  ------------------------------------------------------- */

  router.get("/", async (req, res) => {
    requireNewsReader(
      res.locals.actor,
    );

    const query = parse(
      newsFilters,
      req.query,
    );

    const token =
      cookie.read(
        req.headers.cookie,
      ) ?? "";

    const result = await listNews(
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

  /* -------------------------------------------------------
     ADMINISTRATIVE REVIEW
     GET /:id/review
  ------------------------------------------------------- */

  router.get(
    "/:id/review",

    async (req, res) => {
      const actor = requireNewsReader(
        res.locals.actor,
      );

      requireNewsAdministrator(actor);

      const { id } = parse(
        newsParams,
        req.params,
      );

      const token =
        cookie.read(
          req.headers.cookie,
        ) ?? "";

      const result =
        await getNewsReview(
          id,
          token,
        );

      sendSuccess(
        res,
        result,
      );
    },
  );

  /* -------------------------------------------------------
     NEWS DETAILS
     GET /:id
  ------------------------------------------------------- */

  router.get(
    "/:id",

    async (req, res) => {
      requireNewsReader(
        res.locals.actor,
      );

      const { id } = parse(
        newsParams,
        req.params,
      );

      const token =
        cookie.read(
          req.headers.cookie,
        ) ?? "";

      const result = await getNews(
        id,
        token,
      );

      sendSuccess(
        res,
        result,
      );
    },
  );

  /* -------------------------------------------------------
     CREATE NEWS
     POST /
  ------------------------------------------------------- */

  router.post(
    "/",

    protect,

    async (req, res) => {
      requireNewsCreator(
        res.locals.actor,
      );

      const input = parse(
        createNewsInput,
        req.body,
      );

      const token =
        cookie.read(
          req.headers.cookie,
        ) ?? "";

      const result = await createNews(
        input,
        token,
        res.locals.requestId,
      );

      sendCreated(
        res,
        result,
      );
    },
  );

  /* -------------------------------------------------------
     UPDATE NEWS
     PATCH /:id
  ------------------------------------------------------- */

  router.patch(
    "/:id",

    protect,

    async (req, res) => {
      const actor =
        requireNewsReader(
          res.locals.actor,
        );

      requireNewsCreator(actor);

      const { id } = parse(
        newsParams,
        req.params,
      );

      const input = parse(
        updateNewsInput,
        req.body,
      );

      const token =
        cookie.read(
          req.headers.cookie,
        ) ?? "";

      const result = await updateNews(
        id,

        input,

        token,

        res.locals.requestId,
      );

      sendSuccess(
        res,
        result,
      );
    },
  );

  /* -------------------------------------------------------
     SHARED WORKFLOW HANDLER
  ------------------------------------------------------- */

  function workflow(
    build: WorkflowBuilder,
  ): RequestHandler {
    return async (req, res) => {
      const actor =
        requireNewsReader(
          res.locals.actor,
        );

      const { id } = parse(
        newsParams,
        req.params,
      );

      const command = build(
        id,
        req.body,
      );

      if (
        command.action === "assign" ||
        command.action ===
          "initialize_revision"
      ) {
        requireNewsAssignmentAuthority(
          actor,
        );
      } else {
        requireNewsAdministrator(
          actor,
        );
      }

      const token =
        cookie.read(
          req.headers.cookie,
        ) ?? "";

      const result =
        await executeNewsWorkflow(
          command,

          token,

          res.locals.requestId,
        );

      sendSuccess(
        res,
        result,
      );
    };
  }

  /* -------------------------------------------------------
     ASSIGN EDITOR
     POST /:id/assign
  ------------------------------------------------------- */

  router.post(
    "/:id/assign",

    protect,

    workflow((id, body) => ({
      action: "assign",

      id,

      input: parse(
        assignNewsInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     INITIALIZE LEGACY REVISION
     POST /:id/initialize-revision
  ------------------------------------------------------- */

  router.post(
    "/:id/initialize-revision",

    protect,

    workflow((id, body) => ({
      action: "initialize_revision",

      id,

      input: parse(
        initializeNewsInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     APPROVE NEWS
     POST /:id/approve
  ------------------------------------------------------- */

  router.post(
    "/:id/approve",

    protect,

    workflow((id, body) => ({
      action: "approve",

      id,

      input: parse(
        approveNewsInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     SET OR REMOVE EMBARGO
     POST /:id/embargo
  ------------------------------------------------------- */

  router.post(
    "/:id/embargo",

    protect,

    workflow((id, body) => ({
      action: "set_embargo",

      id,

      input: parse(
        newsEmbargoInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     MANUAL NEWS PUBLICATION
     POST /:id/publish
  ------------------------------------------------------- */

  router.post(
    "/:id/publish",

    protect,

    workflow((id, body) => ({
      action: "publish",

      id,

      input: parse(
        publishNewsInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     LEGACY SCHEDULE RECOVERY
     POST /:id/cancel-schedule

     Existing scheduled articles can be returned to draft.
     Creating new scheduled articles is not supported.
  ------------------------------------------------------- */

  router.post(
    "/:id/cancel-schedule",

    protect,

    workflow((id, body) => ({
      action: "cancel_schedule",

      id,

      input: parse(
        cancelNewsScheduleInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     UNPUBLISH NEWS
     POST /:id/unpublish
  ------------------------------------------------------- */

  router.post(
    "/:id/unpublish",

    protect,

    workflow((id, body) => ({
      action: "unpublish",

      id,

      input: parse(
        unpublishNewsInput,
        body,
      ),
    })),
  );

  /* -------------------------------------------------------
     SOFT DELETE NEWS
     DELETE /:id
  ------------------------------------------------------- */

  router.delete(
    "/:id",

    protect,

    workflow((id, body) => ({
      action: "delete",

      id,

      input: parse(
        deleteNewsInput,
        body,
      ),
    })),
  );

  return router;
}
