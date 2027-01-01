
import { createHash } from "node:crypto";

import { z } from "zod";

import { requireCloudinaryUploadConfig } from "../../config/cloudinary.config.js";

import { AppError } from "../../errors/app.error.js";

import {
  mediaPublicId,
  mediaDeliveryVersion,
} from "../content/content.model.js";

/* =========================================================
   IMAGE UPLOAD LIMITS
========================================================= */

export const MEDIA_UPLOAD_LIMITS = Object.freeze({
  maxBytes: 2 * 1024 * 1024,

  timeoutMS: 15000,
});

export const imageUploadMime = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type ImageUploadMime = z.output<
  typeof imageUploadMime
>;

/* =========================================================
   UPLOADED MEDIA METADATA
========================================================= */

export type UploadedPublicImage = Readonly<{
  provider: "cloudinary";

  assetId: string;

  publicId: string;

  version: number;

  deliveryType: "upload";

  resourceType: "image";

  mime: ImageUploadMime;

  bytes: number;

  width: number;

  height: number;

  visibility: "public";

  status: "ready";
}>;

/* =========================================================
   UPLOAD IDENTIFIER
========================================================= */

const uploadIdSchema = z
  .string()
  .regex(/^[a-f0-9]{24}$/);

/* =========================================================
   PROVIDER RESPONSE VALIDATION
========================================================= */

const uploadResponseSchema = z.object({
  asset_id: z
    .string()
    .min(1)
    .max(240)
    .regex(/^[A-Za-z0-9_-]+$/),

  public_id: mediaPublicId,

  version: mediaDeliveryVersion,

  resource_type: z.literal("image"),

  type: z.literal("upload"),

  format: z.enum(["jpg", "jpeg", "png", "webp"]),

  bytes: z
    .int()
    .min(1)
    .max(MEDIA_UPLOAD_LIMITS.maxBytes),

  width: z.int().min(1).max(50000),

  height: z.int().min(1).max(50000),

  existing: z.boolean().optional(),
});

/* =========================================================
   IMAGE FORMAT MAPPING
========================================================= */

const formatMime = {
  jpg: "image/jpeg",

  jpeg: "image/jpeg",

  png: "image/png",

  webp: "image/webp",
} as const;

const imageExtension = {
  "image/jpeg": "jpg",

  "image/png": "png",

  "image/webp": "webp",
} as const;

/* =========================================================
   SAFE APPLICATION ERRORS
========================================================= */

function invalidImage(): never {
  throw new AppError("Invalid image file.", {
    statusCode: 422,

    code: "VALIDATION_ERROR",

    isOperational: true,
  });
}

function invalidUploadId(): never {
  throw new AppError("Invalid media upload identifier.", {
    statusCode: 422,

    code: "VALIDATION_ERROR",

    isOperational: true,
  });
}

function imageTooLarge(): never {
  throw new AppError(
    "Image exceeds the upload size limit.",
    {
      statusCode: 413,

      code: "PAYLOAD_TOO_LARGE",

      isOperational: true,
    },
  );
}

function uploadUnavailable(): never {
  throw new AppError(
    "Media upload temporarily unavailable.",
    {
      statusCode: 503,

      code: "SERVICE_UNAVAILABLE",

      isOperational: true,
    },
  );
}

/* =========================================================
   IMAGE SIGNATURE VALIDATION
========================================================= */

function matchesImageSignature(
  file: Buffer,

  mime: ImageUploadMime,
): boolean {
  switch (mime) {
    case "image/jpeg":
      return (
        file.length >= 4 &&
        file[0] === 0xff &&
        file[1] === 0xd8 &&
        file[2] === 0xff
      );

    case "image/png":
      return (
        file.length >= 24 &&
        file.subarray(0, 8).equals(
          Buffer.from([
            0x89,
            0x50,
            0x4e,
            0x47,
            0x0d,
            0x0a,
            0x1a,
            0x0a,
          ]),
        )
      );

    case "image/webp":
      return (
        file.length >= 16 &&
        file.subarray(0, 4).toString("ascii") === "RIFF" &&
        file.subarray(8, 12).toString("ascii") === "WEBP"
      );
  }
}

/* =========================================================
   VALIDATE INCOMING IMAGE
========================================================= */

export function validatePublicImageUpload(
  file: Buffer,

  suppliedMime: unknown,
): ImageUploadMime {
  if (!Buffer.isBuffer(file) || file.length === 0) {
    invalidImage();
  }

  if (file.length > MEDIA_UPLOAD_LIMITS.maxBytes) {
    imageTooLarge();
  }

  const parsedMime = imageUploadMime.safeParse(
    suppliedMime,
  );

  if (!parsedMime.success) {
    invalidImage();
  }

  if (!matchesImageSignature(file, parsedMime.data)) {
    invalidImage();
  }

  return parsedMime.data;
}

/* =========================================================
   BUILD RECOVERABLE PUBLIC IDENTIFIER

   The identifier belongs to the reserved MongoDB record.
   Arbitrary Cloudinary destinations are not accepted.
========================================================= */

function buildUploadPublicId(
  uploadId: string,
): string {
  const parsed = uploadIdSchema.safeParse(uploadId);

  if (!parsed.success) {
    invalidUploadId();
  }

  return `openmed/media/${parsed.data}`;
}

/* =========================================================
   SERVER-GENERATED CLOUDINARY SIGNATURE
========================================================= */

function signUpload(
  parameters: Readonly<Record<string, string>>,

  apiSecret: string,
): string {
  const payload = Object.entries(parameters)
    .sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    )
    .map(([name, value]) => `${name}=${value}`)
    .join("&");

  return createHash("sha256")
    .update(payload + apiSecret, "utf8")
    .digest("hex");
}

/* =========================================================
   CLOUDINARY IMAGE UPLOAD

   Upload destinations and provider parameters are
   generated exclusively by the server.

   The MongoDB reservation identifier allows recovery
   if the provider succeeds but persistence fails.
========================================================= */

export async function uploadPublicImage(
  file: Buffer,

  suppliedMime: unknown,

  uploadId: string,
): Promise<UploadedPublicImage> {
  /* -----------------------------------------------------
     VALIDATE IMAGE AND UPLOAD IDENTIFIER
  ----------------------------------------------------- */

  const mime = validatePublicImageUpload(
    file,

    suppliedMime,
  );

  const publicId = buildUploadPublicId(uploadId);

  /* -----------------------------------------------------
     REQUIRE SERVER-SIDE CONFIGURATION
  ----------------------------------------------------- */

  const config = requireCloudinaryUploadConfig();

  /* -----------------------------------------------------
     FIXED CLOUDINARY UPLOAD PARAMETERS
  ----------------------------------------------------- */

  const parameters = {
    allowed_formats: "jpg,jpeg,png,webp",

    overwrite: "false",

    public_id: publicId,

    timestamp: String(
      Math.floor(Date.now() / 1000),
    ),

    type: "upload",
  } as const;

  /* -----------------------------------------------------
     GENERATE SECURE UPLOAD SIGNATURE
  ----------------------------------------------------- */

  const signature = signUpload(
    parameters,

    config.apiSecret,
  );

  /* -----------------------------------------------------
     BUILD MULTIPART PROVIDER REQUEST
  ----------------------------------------------------- */

  const form = new FormData();

  for (const [name, value] of Object.entries(parameters)) {
    form.set(name, value);
  }

  form.set(
    "api_key",

    config.apiKey,
  );

  form.set(
    "signature",

    signature,
  );

  form.set(
    "file",

    new Blob(
      [Uint8Array.from(file)],
      {
        type: mime,
      },
    ),

    `image.${imageExtension[mime]}`,
  );

  /* -----------------------------------------------------
     FIXED CLOUDINARY API DESTINATION
  ----------------------------------------------------- */

  const endpoint =
    `https://api.cloudinary.com/v1_1/` +
    `${config.cloudName}/image/upload`;

  let result: unknown;

  /* -----------------------------------------------------
     EXECUTE BOUNDED UPLOAD REQUEST
  ----------------------------------------------------- */

  try {
    const response = await fetch(endpoint, {
      method: "POST",

      body: form,

      redirect: "error",

      signal: AbortSignal.timeout(
        MEDIA_UPLOAD_LIMITS.timeoutMS,
      ),
    });

    if (!response.ok) {
      uploadUnavailable();
    }

    result = await response.json();
  } catch {
    // Never expose provider responses, configuration,
    // credentials, signatures or transport errors.

    uploadUnavailable();
  }

  /* -----------------------------------------------------
     VALIDATE PROVIDER RESPONSE
  ----------------------------------------------------- */

  const parsed = uploadResponseSchema.safeParse(
    result,
  );

  if (!parsed.success) {
    uploadUnavailable();
  }

  const asset = parsed.data;

  /* -----------------------------------------------------
     VERIFY UPLOAD IDENTITY AND IMAGE FORMAT
  ----------------------------------------------------- */

  if (
    asset.public_id !== publicId ||
    asset.existing === true ||
    formatMime[asset.format] !== mime
  ) {
    uploadUnavailable();
  }

  /* -----------------------------------------------------
     RETURN APPROVED PERSISTENCE METADATA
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
