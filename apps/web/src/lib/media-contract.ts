
import { z } from "zod";

/* =========================================================
   MEDIA CONSTANTS
========================================================= */

export const MEDIA_PAGE_SIZE = 20;

export const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

export const MEDIA_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/* =========================================================
   MEDIA IDENTITY
========================================================= */

export const mediaId = z
  .string()
  .regex(/^[a-f0-9]{24}$/);

const dimension = z
  .int()
  .min(1)
  .max(50000);

const revision = z
  .int()
  .positive()
  .max(2147483647);

/* =========================================================
   APPROVED CLOUDINARY IMAGE
========================================================= */

const cloudinaryUrl = z
  .string()
  .max(1024)
  .regex(
    /^https:\/\/res\.cloudinary\.com\/[a-z0-9][a-z0-9_-]*\/image\/upload\/v[1-9]\d*\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.(?:jpg|png|webp)$/,
  );

export const mediaImage = z
  .strictObject({
    url: cloudinaryUrl,

    alt: z.string().max(250).nullable(),

    caption: z.string().max(500).nullable(),

    width: dimension.nullable(),

    height: dimension.nullable(),
  })
  .refine(
    (image) =>
      (image.width === null) ===
      (image.height === null),
  );

export type MediaImage = z.output<typeof mediaImage>;

/* =========================================================
   ADMIN MEDIA ITEM
========================================================= */

export const mediaItem = z.strictObject({
  id: mediaId,

  revision,

  image: mediaImage.nullable(),
});

export type MediaItem = z.output<typeof mediaItem>;

/* =========================================================
   PENDING MEDIA ITEM
========================================================= */

export const pendingMediaItem = z.strictObject({
  id: mediaId,

  mime: z.enum(MEDIA_IMAGE_TYPES),

  bytes: z
    .int()
    .min(1)
    .max(MEDIA_MAX_BYTES),

  createdAt: z.iso.datetime(),
});

export type PendingMediaItem = z.output<
  typeof pendingMediaItem
>;

/* =========================================================
   PAGINATION
========================================================= */

const pagination = z.object({
  total: z.int().nonnegative(),
});

/* =========================================================
   API RESPONSE CONTRACTS
========================================================= */

export const mediaListResponse = z.object({
  success: z.literal(true),

  data: z.array(mediaItem),

  pagination,
});

export const pendingMediaResponse = z.object({
  success: z.literal(true),

  data: z.array(pendingMediaItem),

  pagination,
});

export const mediaResponse = z.object({
  success: z.literal(true),

  data: mediaItem,
});

export type MediaListResponse = z.output<
  typeof mediaListResponse
>;

export type PendingMediaResponse = z.output<
  typeof pendingMediaResponse
>;

/* =========================================================
   METADATA UPDATE CONTRACT
========================================================= */

export const mediaMetadataInput = z.strictObject({
  expectedVersion: revision,

  alt: z
    .string()
    .trim()
    .min(1)
    .max(250)
    .nullable(),

  caption: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .nullable(),
});

export type MediaMetadataInput = z.output<
  typeof mediaMetadataInput
>;
