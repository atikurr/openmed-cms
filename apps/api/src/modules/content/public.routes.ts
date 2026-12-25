import { Router } from "express";

import {
  sendPaginated,
  sendSuccess,
} from "../../utils/api-response.js";

import {
  createPaginationMeta,
} from "../../utils/pagination.js";

import {
  parsePublicInput,
  publicKinds,
  publicContentSlug,
  publicDetailQuery,
  publicListQuery,
} from "./public.contract.js";

import {
  getPublicContent,
  listPublicContent,
} from "./public.service.js";

export function publicContentRoutes(): Router {
  const router = Router();

  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  for (const kind of publicKinds.options) {
    router.get("/" + kind, async (request, response) => {
      const query = parsePublicInput(
        publicListQuery,
        request.query,
      );

      const result = await listPublicContent(
        kind,
        query,
      );

      sendPaginated(
        response,
        result.rows,
        createPaginationMeta(
          result.total,
          query.page,
          query.limit,
        ),
      );
    });

    router.get(
      "/" + kind + "/:slug",
      async (request, response) => {
        parsePublicInput(
          publicDetailQuery,
          request.query,
        );

        const slug = parsePublicInput(
          publicContentSlug,
          request.params.slug,
        );

        const result = await getPublicContent(
          kind,
          slug,
        );

        sendSuccess(response, result);
      },
    );
  }

  return router;
}