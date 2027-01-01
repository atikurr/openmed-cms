import { z } from "zod";

import { AppError } from "../errors/app.error.js";

/* =========================================================
   CLOUDINARY DELIVERY CONFIGURATION
========================================================= */

const cloudinaryDeliverySchema = z.strictObject({
  cloudName: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9][a-z0-9_-]*$/),
});

export type CloudinaryDeliveryConfig = Readonly<
  z.output<typeof cloudinaryDeliverySchema>
>;

/* =========================================================
   CLOUDINARY UPLOAD CONFIGURATION
========================================================= */

const cloudinaryUploadSchema = cloudinaryDeliverySchema.extend({
  apiKey: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),

  apiSecret: z
    .string()
    .min(16)
    .max(256)
    .regex(/^[A-Za-z0-9_-]+$/),
});

export type CloudinaryUploadConfig = Readonly<
  z.output<typeof cloudinaryUploadSchema>
>;

/* =========================================================
   SAFE CONFIGURATION ERROR
========================================================= */

function configurationUnavailable(): never {
  throw new AppError("Invalid media configuration.", {
    statusCode: 503,

    code: "SERVICE_UNAVAILABLE",

    isOperational: true,
  });
}

/* =========================================================
   PUBLIC IMAGE DELIVERY
========================================================= */

export function cloudinaryDeliveryConfig(): CloudinaryDeliveryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

  if (cloudName === undefined) {
    return null;
  }

  const result = cloudinaryDeliverySchema.safeParse({
    cloudName,
  });

  if (!result.success) {
    configurationUnavailable();
  }

  return Object.freeze(result.data);
}

/* =========================================================
   SERVER-SIDE IMAGE UPLOAD
========================================================= */

export function requireCloudinaryUploadConfig(): CloudinaryUploadConfig {
  const result = cloudinaryUploadSchema.safeParse({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,

    apiKey: process.env.CLOUDINARY_API_KEY,

    apiSecret: process.env.CLOUDINARY_API_SECRET,
  });

  if (!result.success) {
    configurationUnavailable();
  }

  return Object.freeze(result.data);
}
