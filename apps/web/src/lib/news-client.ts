import { z } from "zod";

import { ApiFailure, newsRequest } from "./auth-client";

import {
  NEWS_PAGE_SIZE,
  createNewsContract,
  newsCollectionContract,
  newsDetailContract,
  newsId,
  newsMutationResponse,
  newsReviewResponse,
  newsVersion,
  updateNewsContract,
  type NewsCreateInput,
  type NewsListQuery,
  type NewsUpdateInput,
} from "./news-contract";

/* =========================================================
   WORKFLOW COMMAND VALIDATION
========================================================= */

const version = z.strictObject({
  expectedVersion: newsVersion,
});

const actionContract = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("assign"),
    assignedTo: newsId,
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("initialize-revision"),
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("approve"),
    expectedContentVersion: z.int().positive(),
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("embargo"),
    embargoUntil: z.iso.datetime().nullable(),
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("publish"),
    expiresAt: z.iso.datetime().nullable().optional(),
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("unpublish"),
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("cancel-schedule"),
    ...version.shape,
  }),

  z.strictObject({
    action: z.literal("delete"),
    ...version.shape,
  }),
]);

export type NewsWorkflowAction = z.input<typeof actionContract>;

/* =========================================================
   NEWS LIST
========================================================= */

export async function listNews(query: NewsListQuery) {
  const params = new URLSearchParams({
    page: String(query.page),

    limit: String(NEWS_PAGE_SIZE),

    sort: "updatedAt",

    order: "desc",
  });

  if (query.search.trim()) {
    params.set("search", query.search.trim());
  }

  if (query.status) {
    params.set("status", query.status);
  }

  return newsCollectionContract.parse(
    await newsRequest("?" + params.toString()),
  );
}

/* =========================================================
   NEWS DETAILS
========================================================= */

export async function getNews(id: string) {
  const target = newsId.parse(id);

  const result = newsDetailContract.parse(
    await newsRequest("/" + target),
  );

  if (result.data.id !== target) {
    throw new ApiFailure(502);
  }

  return result.data;
}

/* =========================================================
   ADMINISTRATIVE REVIEW
========================================================= */

export async function getNewsReview(id: string) {
  const target = newsId.parse(id);

  const result = newsReviewResponse.parse(
    await newsRequest("/" + target + "/review"),
  );

  if (result.data.id !== target) {
    throw new ApiFailure(502);
  }

  return result.data;
}

/* =========================================================
   CREATE DRAFT
========================================================= */

export async function createNews(input: NewsCreateInput) {
  const body = createNewsContract.parse(input);

  const result = newsMutationResponse.parse(
    await newsRequest("", "POST", body),
  );

  return result.data.id;
}

/* =========================================================
   UPDATE DRAFT
========================================================= */

export async function updateNews(
  id: string,
  input: NewsUpdateInput,
) {
  const target = newsId.parse(id);

  const body = updateNewsContract.parse(input);

  const result = newsMutationResponse.parse(
    await newsRequest("/" + target, "PATCH", body),
  );

  if (result.data.id !== target) {
    throw new ApiFailure(502);
  }

  return result.data.id;
}

/* =========================================================
   EXECUTE WORKFLOW ACTION
========================================================= */

export async function executeNewsWorkflow(
  id: string,

  input: NewsWorkflowAction,
) {
  const target = newsId.parse(id);

  const { action, ...body } = actionContract.parse(input);

  const suffix =
    action === "delete"
      ? "/" + target
      : "/" + target + "/" + action;

  const result = newsMutationResponse.parse(
    await newsRequest(
      suffix,

      action === "delete" ? "DELETE" : "POST",

      body,
    ),
  );

  if (result.data.id !== target) {
    throw new ApiFailure(502);
  }

  return result.data.id;
}

/* =========================================================
   SAFE USER-FACING ERROR MESSAGES
========================================================= */

export function newsError(error: unknown): string {
  if (error instanceof ApiFailure) {
    switch (error.status) {
      case 400:
        return "The request is invalid.";

      case 401:
        return "Your session has expired. Sign in again.";

      case 403:
        return "Access denied. Check your assignment, permissions or recent sign-in.";

      case 404:
        return "This news article is unavailable.";

      case 409:
        return "The article changed or cannot enter this state. Reload before continuing.";

      case 413:
        return "The content is too large.";

      case 422:
        return "Check the article fields and workflow requirements.";

      case 429:
        return "Too many requests. Please try again later.";

      case 503:
        return "The news service is temporarily unavailable.";
    }
  }

  return "Could not confirm the request. Reload before retrying.";
}