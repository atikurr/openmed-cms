import { z } from "zod";

import type { CloudinaryDeliveryConfig } from "../../config/cloudinary.config.js";

import {
  mediaDeliveryVersion,
  mediaPublicId,
} from "../content/content.model.js";

import { text } from "../shared/persistence.js";

const cloudName = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9][a-z0-9_-]*$/);

const dimension = z.int().min(1).max(50000);

const imageMime = z.enum(["image/jpeg", "image/png", "image/webp"]);

const imageExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

const cloudinaryImageUrl = z
  .string()
  .max(1024)
  .regex(
    /^https:\/\/res\.cloudinary\.com\/[a-z0-9][a-z0-9_-]*\/image\/upload\/v[1-9]\d*\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.(?:jpg|png|webp)$/,
  );

export const publicMediaImageContract = z
  .strictObject({
    url: cloudinaryImageUrl,
    alt: text(250).nullable(),
    caption: text(500).nullable(),
    width: dimension.nullable(),
    height: dimension.nullable(),
  })
  .refine((image) => (image.width === null) === (image.height === null), {
    message: "Image dimensions must be provided together.",
    path: ["width"],
  });

export type PublicMediaImage = z.output<typeof publicMediaImageContract>;

export const publicFeaturedImageContract = publicMediaImageContract.nullable();

export type PublicFeaturedImage = z.output<typeof publicFeaturedImageContract>;

const publicImageProjection = z
  .strictObject({
    provider: z.literal("cloudinary"),
    resourceType: z.literal("image"),
    visibility: z.literal("public"),
    status: z.literal("ready"),
    deliveryType: z.literal("upload"),
    publicId: mediaPublicId,
    version: mediaDeliveryVersion,
    mime: imageMime,
    alt: text(250).optional(),
    caption: text(500).optional(),
    width: dimension.optional(),
    height: dimension.optional(),
  })
  .refine(
    (image) => (image.width === undefined) === (image.height === undefined),
    {
      message: "Image dimensions must be provided together.",
      path: ["width"],
    },
  );

export function parsePublicMediaImage(
  value: unknown,
  config: CloudinaryDeliveryConfig | null,
): PublicFeaturedImage {
  if (config === null) {
    return null;
  }

  const validatedCloudName = cloudName.safeParse(config.cloudName);

  if (!validatedCloudName.success) {
    return null;
  }

  const parsed = publicImageProjection.safeParse(value);

  if (!parsed.success) {
    return null;
  }

  const image = parsed.data;

  const extension = imageExtensions[image.mime];

  const url =
    "https://res.cloudinary.com/" +
    validatedCloudName.data +
    "/image/upload/v" +
    image.version +
    "/" +
    image.publicId +
    "." +
    extension;

  const result = publicMediaImageContract.safeParse({
    url,
    alt: image.alt ?? null,
    caption: image.caption ?? null,
    width: image.width ?? null,
    height: image.height ?? null,
  });

  return result.success ? result.data : null;
}
