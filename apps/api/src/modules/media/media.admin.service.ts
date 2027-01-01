import { Types, type ClientSession } from "mongoose";
import { z } from "zod";

import { requireCloudinaryUploadConfig } from "../../config/cloudinary.config.js";
import { AppError } from "../../errors/app.error.js";

import { AuditLog } from "../auth/history.model.js";
import { allowed, type Principal } from "../auth/permissions.js";

import { Media } from "../content/content.model.js";
import { publicListQuery } from "../content/public.contract.js";

import { transaction } from "../pages/service.js";
import { idText, text, version } from "../shared/persistence.js";

import {
  resolvePublicMediaImage,
  resolvePublicMediaImages,
} from "./media.public.service.js";

import type { PublicFeaturedImage } from "./media.public.contract.js";

import {
  imageUploadMime,
  validatePublicImageUpload,
  uploadPublicImage,
  MEDIA_UPLOAD_LIMITS,
  type ImageUploadMime,
  type UploadedPublicImage,
} from "./media.upload.service.js";

import { recoverPublicImage } from "./media.recovery.service.js";

/* =========================================================
   ADMIN MEDIA VALIDATION
========================================================= */

export const adminMediaListQuery = publicListQuery;

export const adminMediaParams = z.strictObject({
  id: idText,
});

export const adminMediaUpdateInput = z
  .strictObject({
    expectedVersion: version,
    alt: text(250).nullable().optional(),
    caption: text(500).nullable().optional(),
  })
  .refine((value) => value.alt !== undefined || value.caption !== undefined, {
    message: "At least one metadata field is required.",
  });

export type AdminMediaListQuery = z.output<typeof adminMediaListQuery>;

export type AdminMediaUpdateInput = z.output<typeof adminMediaUpdateInput>;

/* =========================================================
   ADMIN RESPONSE CONTRACTS
========================================================= */

export type AdminMediaItem = {
  id: string;
  revision: number;
  image: PublicFeaturedImage;
};

export type AdminMediaListResult = {
  total: number;
  rows: AdminMediaItem[];
};

export type AdminPendingMediaItem = {
  id: string;
  mime: ImageUploadMime;
  bytes: number;
  createdAt: string;
};

export type AdminPendingMediaListResult = {
  total: number;
  rows: AdminPendingMediaItem[];
};

/* =========================================================
   DATABASE PROJECTION VALIDATION
========================================================= */

const revisionSchema = z.int().min(0).max(2147483646);

const pendingProjection = z.strictObject({
  _id: z.instanceof(Types.ObjectId),

  assetId: z.string(),

  mime: imageUploadMime,

  bytes: z.int().min(1).max(MEDIA_UPLOAD_LIMITS.maxBytes),

  createdAt: z.date(),
});

/* =========================================================
   APPROVED INTERNAL WRITE PROJECTION

   Private fields remain protected in shared persistence.
   Only this internal loader reads approved write fields.
========================================================= */

const mediaWriteProjection = {
  _id: 1,

  __v: 1,

  provider: 1,

  assetId: 1,

  publicId: 1,

  version: 1,

  deliveryType: 1,

  resourceType: 1,

  mime: 1,

  bytes: 1,

  width: 1,

  height: 1,

  originalName: 1,

  alt: 1,

  caption: 1,

  uploadedBy: 1,

  visibility: 1,

  status: 1,

  createdAt: 1,

  updatedAt: 1,
} as const;

/* =========================================================
   SAFE APPLICATION ERRORS
========================================================= */

function forbidden(): never {
  throw new AppError("Access denied.", {
    statusCode: 403,
    code: "INSUFFICIENT_PERMISSIONS",
  });
}

function mediaNotFound(): never {
  throw new AppError("Media not found.", {
    statusCode: 404,
    code: "NOT_FOUND",
  });
}

function mediaConflict(): never {
  throw new AppError("Media state conflict.", {
    statusCode: 409,
    code: "CONFLICT",
  });
}

function mediaUnavailable(): never {
  throw new AppError("Media is temporarily unavailable.", {
    statusCode: 503,
    code: "SERVICE_UNAVAILABLE",
    isOperational: true,
  });
}

/* =========================================================
   ADMIN MEDIA AUTHORIZATION
========================================================= */

type MediaAction = "read" | "upload" | "edit" | "recover";

export function requireMediaAccess(
  actor: Principal | undefined,
  action: MediaAction,
): Principal {
  if (!actor || !/^[a-f0-9]{24}$/.test(actor.id)) {
    forbidden();
  }

  const approved =
    action === "read" ||
    actor.roles.includes("super-admin") ||
    actor.roles.includes("administrator");

  if (
    !allowed(actor, "media.manage", {
      resource: "media",
      inScope: true,
      approved,
    })
  ) {
    forbidden();
  }

  return actor;
}

/* =========================================================
   SAFE SEARCH AND IDENTITY HELPERS
========================================================= */

function escapeSearch(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mediaObjectId(value: string): Types.ObjectId {
  const parsed = idText.safeParse(value);

  if (!parsed.success) {
    mediaNotFound();
  }

  return new Types.ObjectId(parsed.data);
}

function mediaRevision(value: unknown): number {
  const parsed = revisionSchema.safeParse(value);

  if (!parsed.success) {
    throw new Error("Invalid media revision.");
  }

  return parsed.data + 1;
}

function reservedAssetId(id: string): string {
  return `pending_${id}`;
}

function reservedPublicId(id: string): string {
  return `openmed/media/${id}`;
}

/* =========================================================
   READY MEDIA FILTER
========================================================= */

function readyMediaFilter() {
  return {
    provider: "cloudinary",

    resourceType: "image",

    deliveryType: "upload",

    visibility: "public",

    status: "ready",
  } as const;
}

/* =========================================================
   SAFE INTERNAL MEDIA WRITE LOADER

   Preserve validated document saves and optimistic
   concurrency without disabling private projections.
========================================================= */

async function loadMediaForWrite(
  id: Types.ObjectId,
  mode: "ready" | "recoverable",
  session: ClientSession,
) {
  const filter =
    mode === "ready"
      ? {
          _id: id,
          ...readyMediaFilter(),
        }
      : {
          _id: id,

          provider: "cloudinary",

          resourceType: "image",

          visibility: "public",

          status: {
            $in: ["pending", "ready"],
          },
        };

  const raw = await Media.collection.findOne(filter, {
    projection: mediaWriteProjection,

    session,

    maxTimeMS: 2000,
  });

  if (!raw) {
    mediaNotFound();
  }

  if (
    !(raw._id instanceof Types.ObjectId) ||
    !raw._id.equals(id) ||
    typeof raw.assetId !== "string" ||
    raw.assetId.length === 0 ||
    !revisionSchema.safeParse(raw.__v).success
  ) {
    mediaUnavailable();
  }

  const record = Media.hydrate(raw);

  record.$session(session);

  if (record.isNew || record.get("assetId") !== raw.assetId) {
    mediaUnavailable();
  }

  return record;
}

/* =========================================================
   RESOLVE ADMIN MEDIA RESPONSE
========================================================= */

async function resolveAdminMedia(
  id: string,
  revision: unknown,
  session: ClientSession,
): Promise<AdminMediaItem> {
  const image = await resolvePublicMediaImage(id, session);

  if (!image) {
    mediaUnavailable();
  }

  return {
    id,

    revision: mediaRevision(revision),

    image,
  };
}

/* =========================================================
   APPEND-ONLY MEDIA AUDIT LOG
========================================================= */

async function auditMedia(
  action: "upload" | "update" | "recover",
  resourceId: Types.ObjectId,
  actor: Principal,
  requestId: string,
  session: ClientSession,
): Promise<void> {
  await new AuditLog({
    action: `media.${action}`,

    resourceType: "media",

    resourceId,

    actorId: new Types.ObjectId(actor.id),

    requestId,

    outcome: "success",

    metadata: {
      channel: "admin",
    },
  }).save({
    session,
  });
}

/* =========================================================
   LIST READY MEDIA
========================================================= */

export async function listAdminMedia(
  actor: Principal,
  query: AdminMediaListQuery,
): Promise<AdminMediaListResult> {
  requireMediaAccess(actor, "read");

  const search = query.search ? escapeSearch(query.search) : undefined;

  const filter = {
    ...readyMediaFilter(),

    ...(search
      ? {
          $or: [
            {
              alt: {
                $regex: search,
                $options: "i",
              },
            },
            {
              caption: {
                $regex: search,
                $options: "i",
              },
            },
          ],
        }
      : {}),
  };

  return transaction(async (session) => {
    const total = await Media.collection.countDocuments(filter, {
      session,
      maxTimeMS: 2000,
    });

    const records = await Media.collection
      .find(filter, {
        session,

        projection: {
          _id: 1,
          __v: 1,
        },

        sort: {
          createdAt: -1,
          _id: 1,
        },

        skip: (query.page - 1) * query.limit,

        limit: query.limit,

        maxTimeMS: 2000,
      })
      .toArray();

    const items = records.map((record) => {
      if (!(record._id instanceof Types.ObjectId)) {
        throw new Error("Invalid media identity.");
      }

      return {
        id: record._id.toHexString(),

        revision: mediaRevision(record.__v),
      };
    });

    const images = await resolvePublicMediaImages(
      items.map((item) => item.id),
      session,
    );

    return {
      total,

      rows: items.map((item) => ({
        ...item,

        image: images.get(item.id) ?? null,
      })),
    };
  });
}

/* =========================================================
   FINALIZE RESERVED MEDIA UPLOAD

   Database changes and audit records are committed
   together. Provider operations occur outside the
   database transaction.
========================================================= */

async function finalizeUpload(
  actor: Principal,
  mediaId: string,
  uploaded: UploadedPublicImage,
  requestId: string,
  action: "upload" | "recover",
): Promise<AdminMediaItem> {
  const id = mediaObjectId(mediaId);

  if (uploaded.publicId !== reservedPublicId(mediaId)) {
    mediaConflict();
  }

  return transaction(async (session) => {
    const record = await loadMediaForWrite(id, "recoverable", session);

    /* ===================================================
       ALREADY FINALIZED
    =================================================== */

    if (record.get("status") === "ready") {
      if (
        record.get("assetId") !== uploaded.assetId ||
        record.get("publicId") !== uploaded.publicId ||
        record.get("version") !== uploaded.version ||
        record.get("deliveryType") !== "upload"
      ) {
        mediaConflict();
      }

      return resolveAdminMedia(mediaId, record.get("__v"), session);
    }

    /* ===================================================
       CHECK ORIGINAL RESERVATION
    =================================================== */

    if (
      record.get("status") !== "pending" ||
      record.get("assetId") !== reservedAssetId(mediaId) ||
      record.get("mime") !== uploaded.mime
    ) {
      mediaConflict();
    }

    /* ===================================================
       SAVE VERIFIED PROVIDER METADATA
    =================================================== */

    record.set({
      ...uploaded,
    });

    await record.save({
      session,
    });

    await auditMedia(action, id, actor, requestId, session);

    return resolveAdminMedia(mediaId, record.get("__v"), session);
  });
}

/* =========================================================
   UPLOAD PUBLIC IMAGE WITH AUTOMATIC RECOVERY
========================================================= */

export async function uploadAdminMedia(
  actor: Principal,
  file: Buffer,
  suppliedMime: unknown,
  requestId: string,
): Promise<AdminMediaItem> {
  requireMediaAccess(actor, "upload");

  const mime = validatePublicImageUpload(file, suppliedMime);

  requireCloudinaryUploadConfig();

  const id = new Types.ObjectId();

  const mediaId = id.toHexString();

  const actorId = new Types.ObjectId(actor.id);

  /* =====================================================
     RESERVE DATABASE RECORD
  ===================================================== */

  await transaction(async (session) => {
    const pending = new Media({
      _id: id,

      provider: "cloudinary",

      assetId: reservedAssetId(mediaId),

      resourceType: "image",

      mime,

      bytes: file.length,

      uploadedBy: actorId,

      visibility: "public",

      status: "pending",
    });

    await pending.save({
      session,
    });
  });

  /* =====================================================
     UPLOAD TO CLOUDINARY
  ===================================================== */

  let stage: "provider-upload" | "database-finalize" = "provider-upload";

  try {
    const uploaded = await uploadPublicImage(file, mime, mediaId);

    stage = "database-finalize";

    return await finalizeUpload(actor, mediaId, uploaded, requestId, "upload");
  } catch (error) {
    /* ===================================================
       RECOVER TEMPORARY SERVICE FAILURES ONLY
    =================================================== */

    if (!(error instanceof AppError) || error.statusCode !== 503) {
      throw error;
    }

    if (process.env.NODE_ENV === "development") {
      console.warn(`[Media] Temporary failure at: ${stage}`);
    }

    /* ===================================================
       AUTOMATIC RECOVERY

       Read the existing reserved asset instead of
       uploading the same file again.
    =================================================== */

    let recovered: UploadedPublicImage | null;

    try {
      recovered = await recoverPublicImage(mediaId, mime);
    } catch {
      if (process.env.NODE_ENV === "development") {
        console.warn("[Media] Provider recovery unavailable.");
      }

      throw error;
    }

    /* ===================================================
       KEEP PENDING IF VERIFIED ASSET IS NOT FOUND
    =================================================== */

    if (!recovered) {
      if (process.env.NODE_ENV === "development") {
        console.warn("[Media] Reserved provider asset not found.");
      }

      throw error;
    }

    /* ===================================================
       FINALIZE RECOVERED ASSET
    =================================================== */

    const result = await finalizeUpload(
      actor,
      mediaId,
      recovered,
      requestId,
      "recover",
    );

    if (process.env.NODE_ENV === "development") {
      console.info("[Media] Automatic recovery successful.");
    }

    return result;
  }
}

/* =========================================================
   UPDATE MEDIA METADATA
========================================================= */

export async function updateAdminMedia(
  actor: Principal,
  mediaId: string,
  input: AdminMediaUpdateInput,
  requestId: string,
): Promise<AdminMediaItem> {
  requireMediaAccess(actor, "edit");

  const id = mediaObjectId(mediaId);

  return transaction(async (session) => {
    const record = await loadMediaForWrite(id, "ready", session);

    /* ===================================================
       OPTIMISTIC CONCURRENCY
    =================================================== */

    const revision = mediaRevision(record.get("__v"));

    if (revision !== input.expectedVersion) {
      mediaConflict();
    }

    /* ===================================================
       UPDATE APPROVED FIELDS ONLY
    =================================================== */

    if (input.alt !== undefined) {
      record.set("alt", input.alt ?? undefined);
    }

    if (input.caption !== undefined) {
      record.set("caption", input.caption ?? undefined);
    }

    /* ===================================================
       SAVE METADATA AND AUDIT RECORD
    =================================================== */

    await record.save({
      session,
    });

    await auditMedia("update", id, actor, requestId, session);

    return resolveAdminMedia(mediaId, record.get("__v"), session);
  });
}

/* =========================================================
   LIST RECOVERABLE PENDING UPLOADS
========================================================= */

export async function listPendingAdminMedia(
  actor: Principal,
  query: AdminMediaListQuery,
): Promise<AdminPendingMediaListResult> {
  requireMediaAccess(actor, "recover");

  if (query.search && !idText.safeParse(query.search).success) {
    return {
      total: 0,
      rows: [],
    };
  }

  const filter = {
    provider: "cloudinary",

    resourceType: "image",

    visibility: "public",

    status: "pending",

    assetId: {
      $regex: /^pending_[a-f0-9]{24}$/,
    },

    ...(query.search
      ? {
          _id: mediaObjectId(query.search),
        }
      : {}),
  };

  return transaction(async (session) => {
    const total = await Media.collection.countDocuments(filter, {
      session,
      maxTimeMS: 2000,
    });

    const records = await Media.collection
      .find(filter, {
        session,

        projection: {
          _id: 1,

          assetId: 1,

          mime: 1,

          bytes: 1,

          createdAt: 1,
        },

        sort: {
          createdAt: -1,

          _id: 1,
        },

        skip: (query.page - 1) * query.limit,

        limit: query.limit,

        maxTimeMS: 2000,
      })
      .toArray();

    const rows = records.map((record) => {
      const parsed = pendingProjection.parse(record);

      const id = parsed._id.toHexString();

      if (parsed.assetId !== reservedAssetId(id)) {
        throw new Error("Invalid media reservation.");
      }

      return {
        id,

        mime: parsed.mime,

        bytes: parsed.bytes,

        createdAt: parsed.createdAt.toISOString(),
      };
    });

    return {
      total,
      rows,
    };
  });
}

/* =========================================================
   MANUAL RECOVERY OF PENDING UPLOAD

   Existing assets are verified before persistence.
   Recovery never deletes or overwrites provider assets.
========================================================= */

export async function recoverAdminMedia(
  actor: Principal,
  mediaId: string,
  requestId: string,
): Promise<AdminMediaItem> {
  requireMediaAccess(actor, "recover");

  const id = mediaObjectId(mediaId);

  /* =====================================================
     VALIDATE EXISTING DATABASE RESERVATION
  ===================================================== */

  const state = await transaction(async (session) => {
    const record = await loadMediaForWrite(id, "recoverable", session);

    /* =================================================
         ALREADY FINALIZED
      ================================================= */

    if (record.get("status") === "ready") {
      if (
        record.get("publicId") !== reservedPublicId(mediaId) ||
        record.get("deliveryType") !== "upload"
      ) {
        mediaConflict();
      }

      return {
        kind: "ready" as const,

        item: await resolveAdminMedia(mediaId, record.get("__v"), session),
      };
    }

    /* =================================================
         VALIDATE PENDING RESERVATION
      ================================================= */

    if (
      record.get("status") !== "pending" ||
      record.get("assetId") !== reservedAssetId(mediaId)
    ) {
      mediaConflict();
    }

    const mime = imageUploadMime.safeParse(record.get("mime"));

    if (!mime.success) {
      mediaConflict();
    }

    return {
      kind: "pending" as const,

      mime: mime.data,
    };
  });

  /* =====================================================
     RETURN EXISTING READY MEDIA
  ===================================================== */

  if (state.kind === "ready") {
    return state.item;
  }

  /* =====================================================
     VERIFY RESERVED CLOUDINARY ASSET
  ===================================================== */

  const uploaded = await recoverPublicImage(mediaId, state.mime);

  if (!uploaded) {
    mediaNotFound();
  }

  /* =====================================================
     FINALIZE VERIFIED RECOVERED IMAGE
  ===================================================== */

  return finalizeUpload(actor, mediaId, uploaded, requestId, "recover");
}
