
import { Router } from "express";

import {
  sendPaginated,
  sendSuccess,
} from "../../utils/api-response.js";

import {
  createPaginationMeta,
} from "../../utils/pagination.js";

import {
  parsePublicNewsInput,
  publicNewsListQuery,
  publicNewsDetailQuery,
  publicNewsParams,
} from "./news.public.contract.js";

import {
  listPublicNews,
  getPublicNews,
} from "./news.public.service.js";

/* =========================================================
   PUBLIC NEWS ROUTER
========================================================= */

export function publicNewsRoutes(): Router {
  const router = Router();

  /* -----------------------------------------------------
     PUBLIC RESPONSE CACHE POLICY
  ----------------------------------------------------- */

  router.use((_request, response, next) => {
    response.setHeader(
      "Cache-Control",
      "no-store",
    );

    next();
  });

  /* -----------------------------------------------------
     GET PUBLIC NEWS LIST
  ----------------------------------------------------- */

  router.get(
    "/",

    async (request, response) => {
      const query = parsePublicNewsInput(
        publicNewsListQuery,
        request.query,
      );

      const result = await listPublicNews(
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
    },
  );

  /* -----------------------------------------------------
     GET PUBLIC NEWS DETAILS
  ----------------------------------------------------- */

  router.get(
    "/:slug",

    async (request, response) => {
      parsePublicNewsInput(
        publicNewsDetailQuery,
        request.query,
      );

      const { slug } = parsePublicNewsInput(
        publicNewsParams,
        request.params,
      );

      const result = await getPublicNews(
        slug,
      );

      sendSuccess(
        response,
        result,
      );
    },
  );

  return router;
}
