import { Types, type ClientSession } from "mongoose";

import { cloudinaryDeliveryConfig } from "../../config/cloudinary.config.js";

import { Media } from "../content/content.model.js";
import { idText } from "../shared/persistence.js";

import {
  parsePublicMediaImage,
  type PublicMediaImage,
  type PublicFeaturedImage,
} from "./media.public.contract.js";

const MAX_MEDIA_BATCH_SIZE = 24;
const QUERY_TIMEOUT_MS = 2000;

const mediaProjection = {
  _id: 1,
  provider: 1,
  resourceType: 1,
  visibility: 1,
  status: 1,
  deliveryType: 1,
  publicId: 1,
  version: 1,
  mime: 1,
  alt: 1,
  caption: 1,
  width: 1,
  height: 1,
} as const;

export type PublicMediaImages = ReadonlyMap<string, PublicMediaImage>;

/**
 * Resolve public image references from validated published content.
 *
 * Native collection access is intentionally limited to this
 * read-only operation because delivery metadata is excluded
 * from normal Mongoose projections.
 */
export async function resolvePublicMediaImages(
  mediaIds: readonly (string | undefined)[],
  session: ClientSession,
): Promise<PublicMediaImages> {
  const images = new Map<string, PublicMediaImage>();

  if (mediaIds.length > MAX_MEDIA_BATCH_SIZE) {
    throw new Error("Public media batch limit exceeded.");
  }

  const uniqueIds = new Set<string>();

  for (const mediaId of mediaIds) {
    const parsed = idText.safeParse(mediaId);

    if (parsed.success) {
      uniqueIds.add(parsed.data);
    }
  }

  if (uniqueIds.size === 0) {
    return images;
  }

  const config = cloudinaryDeliveryConfig();

  if (config === null) {
    return images;
  }

  const objectIds = Array.from(
    uniqueIds,
    (mediaId) => new Types.ObjectId(mediaId),
  );

  const records = await Media.collection
    .find(
      {
        _id: {
          $in: objectIds,
        },
        provider: "cloudinary",
        resourceType: "image",
        visibility: "public",
        status: "ready",
        deliveryType: "upload",
      },
      {
        projection: mediaProjection,
        session,
        maxTimeMS: QUERY_TIMEOUT_MS,
        limit: objectIds.length,
      },
    )
    .toArray();

  for (const record of records) {
    if (!(record._id instanceof Types.ObjectId)) {
      continue;
    }

    const mediaId = record._id.toHexString();

    if (!uniqueIds.has(mediaId)) {
      continue;
    }

    const image = parsePublicMediaImage(
      {
        provider: record.provider,
        resourceType: record.resourceType,
        visibility: record.visibility,
        status: record.status,
        deliveryType: record.deliveryType,
        publicId: record.publicId,
        version: record.version,
        mime: record.mime,
        alt: record.alt,
        caption: record.caption,
        width: record.width,
        height: record.height,
      },
      config,
    );

    if (image !== null) {
      images.set(mediaId, image);
    }
  }

  return images;
}

/**
 * Resolve a single public featured image using the same
 * eligibility rules as the batch resolver.
 */
export async function resolvePublicMediaImage(
  mediaId: string | undefined,
  session: ClientSession,
): Promise<PublicFeaturedImage> {
  if (mediaId === undefined) {
    return null;
  }

  const images = await resolvePublicMediaImages([mediaId], session);

  return images.get(mediaId) ?? null;
}
