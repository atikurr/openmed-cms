
import { z } from "zod";

import { requireCloudinaryUploadConfig } from "../../config/cloudinary.config.js";

import { AppError } from "../../errors/app.error.js";

import {
  mediaPublicId,
  mediaDeliveryVersion,
} from "../content/content.model.js";

import {
  imageUploadMime,
  MEDIA_UPLOAD_LIMITS,
  type ImageUploadMime,
  type UploadedPublicImage,
} from "./media.upload.service.js";

/* =========================================================
   PROVIDER RECOVERY CONTRACT
========================================================= */

const recoverySchema = z.object({
  asset_id: z
    .string()
    .min(1)
    .max(240)
    .regex(/^[A-Za-z0-9_-]+$/),

  public_id: mediaPublicId,

  version: mediaDeliveryVersion,

  resource_type: z.literal("image"),

  type: z.literal("upload"),

  format: z.enum([
    "jpg",
    "jpeg",
    "png",
    "webp",
  ]),

  bytes: z
    .int()
    .min(1)
    .max(MEDIA_UPLOAD_LIMITS.maxBytes),

  width: z.int().min(1).max(50000),

  height: z.int().min(1).max(50000),

  placeholder: z.boolean().optional(),
});

const uploadIdSchema = z
  .string()
  .regex(/^[a-f0-9]{24}$/);

const formatMime = {
  jpg: "image/jpeg",

  jpeg: "image/jpeg",

  png: "image/png",

  webp: "image/webp",
} as const;

/* =========================================================
   SAFE RECOVERY ERROR
========================================================= */

function recoveryUnavailable(): never {
  throw new AppError(
    "Media recovery temporarily unavailable.",
    {
      statusCode: 503,

      code: "SERVICE_UNAVAILABLE",

      isOperational: true,
    },
  );
}

/* =========================================================
   RECOVER EXISTING PROVIDER ASSET

   Recovery only reads the provider asset reserved
   for an existing MongoDB media record.
========================================================= */

export async function recoverPublicImage(
  uploadId: string,

  expectedMime: ImageUploadMime,
): Promise<UploadedPublicImage | null> {
  const id = uploadIdSchema.safeParse(uploadId);

  const mime = imageUploadMime.safeParse(expectedMime);

  if (!id.success || !mime.success) {
    recoveryUnavailable();
  }

  const config = requireCloudinaryUploadConfig();

  const publicId = `openmed/media/${id.data}`;

  const endpoint =
    `https://api.cloudinary.com/v1_1/` +
    `${config.cloudName}/resources/image/upload/` +
    encodeURIComponent(publicId);

  const credentials = Buffer.from(
    config.apiKey + ":" + config.apiSecret,

    "utf8",
  ).toString("base64");

  let result: unknown;

  try {
    const response = await fetch(endpoint, {
      method: "GET",

      headers: {
        Authorization: "Basic " + credentials,

        Accept: "application/json",
      },

      redirect: "error",

      signal: AbortSignal.timeout(
        MEDIA_UPLOAD_LIMITS.timeoutMS,
      ),
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      recoveryUnavailable();
    }

    result = await response.json();
  } catch {
    recoveryUnavailable();
  }

  /* -----------------------------------------------------
     VALIDATE PROVIDER RESPONSE
  ----------------------------------------------------- */

  const parsed = recoverySchema.safeParse(result);

  if (!parsed.success) {
    recoveryUnavailable();
  }

  const asset = parsed.data;

  if (
    asset.placeholder === true ||
    asset.public_id !== publicId ||
    formatMime[asset.format] !== mime.data
  ) {
    recoveryUnavailable();
  }

  /* -----------------------------------------------------
     APPROVED MEDIA METADATA
  ----------------------------------------------------- */

  return Object.freeze({
    provider: "cloudinary",

    assetId: asset.asset_id,

    publicId: asset.public_id,

    version: asset.version,

    deliveryType: "upload",

    resourceType: "image",

    mime: formatMime[asset.format],

    bytes: asset.bytes,

    width: asset.width,

    height: asset.height,

    visibility: "public",

    status: "ready",
  });
}
