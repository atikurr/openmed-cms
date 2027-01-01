import { z } from "zod";

import {
  richText,
  publicListResponse,
} from "./contract";

import { mediaImage } from "../media-contract";

/* =========================================================
   PUBLIC NEWS SLUG
========================================================= */

export const publicNewsSlug = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/* =========================================================
   PUBLISHED NEWS LIST ITEM
========================================================= */

export const publicNewsItem = z.strictObject({
  title: z.string().min(1).max(180),

  slug: publicNewsSlug,

  summary: z.string().max(600),

  publishedAt: z.iso.datetime(),

  featuredImage: mediaImage.nullable(),
});

/* =========================================================
   PUBLISHED NEWS DETAILS
========================================================= */

export const publicNewsDetail = publicNewsItem.extend({
  body: richText,
});

/* =========================================================
   RESPONSE CONTRACTS
========================================================= */

export const publicNewsListResponse = z.object({
  success: z.literal(true),

  data: z.array(publicNewsItem).max(24),

  pagination: publicListResponse.shape.pagination,
});

export const publicNewsDetailResponse = z.object({
  success: z.literal(true),

  data: publicNewsDetail,
});

/* =========================================================
   TYPES
========================================================= */

export type PublicNewsItem = z.output<
  typeof publicNewsItem
>;

export type PublicNewsDetail = z.output<
  typeof publicNewsDetail
>;

export type PublicNewsList = z.output<
  typeof publicNewsListResponse
>;

/* =========================================================
   PUBLIC NEWS PATH
========================================================= */

export function publicNewsPath(slug: string) {
  return "/news/" + encodeURIComponent(
    publicNewsSlug.parse(slug),
  );
}