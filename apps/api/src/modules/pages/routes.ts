import { Router, type RequestHandler } from "express";

import { AppError } from "../../errors/app.error.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../utils/api-response.js";
import { isPlainData } from "../shared/persistence.js";
import type { SessionCookie } from "../auth/session.cookie.js";
import { authorize } from "./policy.js";
import { list, load, published, summary } from "./repository.js";
import { execute, transaction } from "./service.js";
import {
  draft,
  edit,
  filters,
  pageParams,
  change,
  publishedQuery,
  type Command,
} from "./validation.js";

export function pageRoutes(
  authenticate: RequestHandler,
  protect: RequestHandler,
  cookie: SessionCookie,
): Router {
  const router = Router();
  router.use(authenticate);
  router.use((req, _res, next) => {
    if (
      !isPlainData(req.query) ||
      (req.body !== undefined && !isPlainData(req.body))
    ) {
      throw new AppError("Invalid page data.", {
        statusCode: 422,
        code: "VALIDATION_ERROR",
      });
    }
    next();
  });
  router.get("/", validate({ query: filters }), async (_req, res) => {
    authorize(res.locals.actor, "read");
    const result = await transaction((session) =>
      list(res.locals.validated.query, session),
    );
    sendPaginated(res, result.data, result.pagination);
  });
  router.get("/:id", validate({ params: pageParams }), async (_req, res) => {
    authorize(res.locals.actor, "read");
    const { page, content } = await transaction((session) =>
      load(res.locals.validated.params.id, session),
    );
    sendSuccess(res, { ...summary(page), content });
  });
  function write(action: Command["action"]): RequestHandler {
    return async (req, res) => {
      authorize(res.locals.actor, action);
      const { params, body } = res.locals.validated;
      const command: Command =
        action === "create"
          ? { action, input: body }
          : { action, id: params.id, input: body };
      const data = await execute(
        command,
        cookie.read(req.headers.cookie) ?? "",
        res.locals.requestId,
      );
      if (action === "create") sendCreated(res, data);
      else sendSuccess(res, data);
    };
  }
  router.post("/", protect, validate({ body: draft }), write("create"));
  router.patch(
    "/:id",
    protect,
    validate({ params: pageParams, body: edit }),
    write("edit"),
  );
  for (const action of ["publish", "unpublish"] as const) {
    router.post(
      "/:id/" + action,
      protect,
      validate({ params: pageParams, body: change }),
      write(action),
    );
  }
  return router;
}

export const publishedPages: Router = Router().get(
  "/",
  validate({ query: publishedQuery }),
  async (_req, res) => {
    const data = await transaction((session) =>
      published(res.locals.validated.query.path, session),
    );
    sendSuccess(res, data);
  },
);
