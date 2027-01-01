import { z } from "zod";

import { documentSchema } from "@/components/pages/contract";

/* =========================================================
   SHARED NEWS VALIDATION
========================================================= */

export const newsId = z
  .string()
  .regex(/^[a-f0-9]{24}$/);

export const newsStatus = z.enum([
  "draft",
  "in_review",
  "scheduled",
  "published",
  "archived",
]);

export const newsVersion = z.int().nonnegative();

const date = z.iso.datetime();

const contentVersion = z.int().positive();

export const NEWS_PAGE_SIZE = 20;

/* =========================================================
   ARTICLE CONTENT
========================================================= */

export const newsContent = z.strictObject({
  title: z.string().trim().min(1).max(180),

  slug: z
    .string()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

  summary: z.string().trim().min(1).max(600),

  body: documentSchema,

  featuredMediaId: newsId.optional(),
});

export const createNewsContract = newsContent;

export const updateNewsContract = newsContent.extend({
  expectedVersion: newsVersion,

  featuredMediaId: newsId.nullable().optional(),
});

/* =========================================================
   AUTHORIZED ARTICLE RESPONSE
========================================================= */

export const newsItemContract = newsContent.extend({
  id: newsId,

  status: newsStatus,

  updatedAt: date,

  version: newsVersion.nullable(),

  publishedAt: date.nullable(),

  scheduledAt: date.nullable(),

  expiresAt: date.nullable(),
});

/* =========================================================
   WORKFLOW RESPONSE
========================================================= */

export const newsWorkflowContract = z.strictObject({
  id: newsId,

  status: newsStatus,

  assignedTo: newsId.nullable(),

  contentVersion: contentVersion.nullable(),

  approvedBy: newsId.nullable(),

  approvedAt: date.nullable(),

  approvedVersion: contentVersion.nullable(),

  embargoUntil: date.nullable(),

  scheduledAt: date.nullable(),

  publishedAt: date.nullable(),

  expiresAt: date.nullable(),

  deletedAt: date.nullable(),

  version: newsVersion,

  updatedAt: date,
});

/* =========================================================
   INDEPENDENT ADMINISTRATIVE REVIEW
========================================================= */

export const newsReviewContract = newsWorkflowContract.extend({
  ...newsContent.shape,

  createdBy: newsId,

  updatedBy: newsId,
});

/* =========================================================
   API RESPONSE ENVELOPES
========================================================= */

export const newsCollectionContract = z.object({
  success: z.literal(true),

  data: z.array(newsItemContract),

  pagination: z.object({
    total: z.int().nonnegative(),
  }),
});

export const newsDetailContract = z.object({
  success: z.literal(true),

  data: newsItemContract,
});

export const newsReviewResponse = z.object({
  success: z.literal(true),

  data: newsReviewContract,
});

export const newsMutationResponse = z.object({
  success: z.literal(true),

  data: z.object({
    id: newsId,
  }),
});

/* =========================================================
   APPLICATION TYPES
========================================================= */

export type NewsId = z.output<typeof newsId>;

export type NewsStatus = z.output<typeof newsStatus>;

export type NewsItem = z.output<typeof newsItemContract>;

export type NewsReview = z.output<typeof newsReviewContract>;

export type NewsCreateInput = z.input<typeof createNewsContract>;

export type NewsUpdateInput = z.input<typeof updateNewsContract>;

export type NewsAccess = {
  actorId: string;

  canEdit: boolean;

  canReview: boolean;

  canUseMedia: boolean;

  canUploadMedia: boolean;
};

export type NewsListQuery = {
  page: number;

  search: string;

  status: NewsStatus | "";
};

export const newsLabels: Record<NewsStatus, string> = {
  draft: "Draft",

  in_review: "In review",

  scheduled: "Legacy scheduled",

  published: "Published",

  archived: "Archived",
};
