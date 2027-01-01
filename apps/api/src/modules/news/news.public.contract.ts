import { z } from "zod";
import { AppError } from "../../errors/app.error.js";
import { publicSlug } from "../content/blocks.js";
import {
  publicListQuery,
  publicDetailQuery,
} from "../content/public.contract.js";
import {
  publicFeaturedImageContract,
  type PublicFeaturedImage,
} from "../media/media.public.contract.js";
import { articleInput, newsPublishedSnapshot } from "./news.model.js";

/* =========================================================
   PUBLIC NEWS LIST QUERY
========================================================= */

export const publicNewsListQuery = publicListQuery;

export type PublicNewsListQuery = z.output<typeof publicNewsListQuery>;

/* =========================================================
   PUBLIC NEWS DETAIL QUERY
========================================================= */

export const publicNewsDetailQuery = publicDetailQuery;

/* =========================================================
   PUBLIC NEWS SLUG
========================================================= */

export const publicNewsSlug = publicSlug;

export const publicNewsParams = z.strictObject({
  slug: publicNewsSlug,
});

export type PublicNewsParams = z.output<typeof publicNewsParams>;

/* =========================================================
   PUBLICATION DATE CONTRACT
========================================================= */

const publicationDate = z.iso.datetime();

/* =========================================================
   PUBLIC NEWS LIST ITEM CONTRACT
========================================================= */

export const publicNewsListItemContract = articleInput
  .pick({
    title: true,
    slug: true,
    summary: true,
  })
  .extend({
    publishedAt: publicationDate,
    featuredImage: publicFeaturedImageContract,
  });

export type PublicNewsListItem = z.output<typeof publicNewsListItemContract>;

/* =========================================================
   PUBLIC NEWS DETAIL CONTRACT
========================================================= */

export const publicNewsDetailContract = articleInput.extend({
  publishedAt: publicationDate,
  featuredImage: publicFeaturedImageContract,
});

export type PublicNewsDetail = z.output<typeof publicNewsDetailContract>;

/* =========================================================
   INTERNAL PUBLICATION PROJECTION
========================================================= */

const publicationProjection = z.strictObject({
  slug: publicNewsSlug,
  status: z.literal("published"),
  deletedAt: z.null().optional(),
  publishedAt: z.date(),
  expiresAt: z.date().optional(),
  publishedSnapshot: newsPublishedSnapshot,
});

/* =========================================================
   VALIDATED PUBLICATION TYPE
========================================================= */

export type PublicNewsPublication = {
  content: z.output<typeof newsPublishedSnapshot>;
  publishedAt: string;
};

/* =========================================================
   PUBLIC REQUEST VALIDATION
========================================================= */

export function parsePublicNewsInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
): T {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new AppError("Invalid public news request.", {
      statusCode: 422,
      code: "VALIDATION_ERROR",
    });
  }

  return parsed.data;
}

/* =========================================================
   PUBLICATION VALIDATION
========================================================= */

export function parsePublishedNews(
  value: unknown,
  now: Date,
): PublicNewsPublication | null {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return null;
  }

  const parsed = publicationProjection.safeParse(value);

  if (!parsed.success) {
    return null;
  }

  const { slug, publishedAt, expiresAt, publishedSnapshot } = parsed.data;

  const currentTime = now.getTime();
  const publicationTime = publishedAt.getTime();

  if (!Number.isFinite(publicationTime) || publicationTime > currentTime) {
    return null;
  }

  if (expiresAt !== undefined) {
    const expirationTime = expiresAt.getTime();

    if (
      !Number.isFinite(expirationTime) ||
      expirationTime <= publicationTime ||
      expirationTime <= currentTime
    ) {
      return null;
    }
  }

  if (publishedSnapshot.slug !== slug) {
    return null;
  }

  return {
    content: publishedSnapshot,
    publishedAt: publishedAt.toISOString(),
  };
}

/* =========================================================
   PUBLIC NEWS LIST SERIALIZATION
========================================================= */

export function publicNewsListItem(
  publication: PublicNewsPublication,
  featuredImage: PublicFeaturedImage = null,
): PublicNewsListItem {
  const { content, publishedAt } = publication;

  return publicNewsListItemContract.parse({
    title: content.title,
    slug: content.slug,
    summary: content.summary,
    publishedAt,
    featuredImage,
  });
}

/* =========================================================
   PUBLIC NEWS DETAIL SERIALIZATION
========================================================= */

export function publicNewsDetail(
  publication: PublicNewsPublication,
  featuredImage: PublicFeaturedImage = null,
): PublicNewsDetail {
  const { content, publishedAt } = publication;

  return publicNewsDetailContract.parse({
    title: content.title,
    slug: content.slug,
    summary: content.summary,
    body: content.body,
    publishedAt,
    featuredImage,
  });
}
