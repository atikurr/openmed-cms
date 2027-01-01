
import { z } from "zod";

import {
  ApiFailure,
  mediaRequest,
} from "./auth-client";

import {
  MEDIA_IMAGE_TYPES,
  MEDIA_MAX_BYTES,
  MEDIA_PAGE_SIZE,
  mediaId,
  mediaListResponse,
  pendingMediaResponse,
  mediaResponse,
  mediaMetadataInput,
  type MediaMetadataInput,
} from "./media-contract";

/* =========================================================
   SAFE API RESPONSE PARSER
========================================================= */

function parseResponse<T>(
  schema: z.ZodType<T>,

  value: unknown,
): T {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new ApiFailure(502);
  }

  return result.data;
}

/* =========================================================
   VALIDATE MEDIA ID
========================================================= */

function validId(value: string): string {
  const result = mediaId.safeParse(value);

  if (!result.success) {
    throw new ApiFailure(400);
  }

  return result.data;
}

/* =========================================================
   PAGINATION QUERY
========================================================= */

function queryString(
  page: number,

  search = "",
): string {
  if (
    !Number.isSafeInteger(page) ||
    page < 1
  ) {
    throw new ApiFailure(400);
  }

  const params = new URLSearchParams({
    page: String(page),

    limit: String(MEDIA_PAGE_SIZE),
  });

  if (search.trim()) {
    params.set(
      "search",

      search.trim(),
    );
  }

  return "?" + params.toString();
}

/* =========================================================
   LIST MEDIA
========================================================= */

export async function listMedia(
  page = 1,

  search = "",
) {
  const result = await mediaRequest(
    queryString(page, search),
  );

  return parseResponse(
    mediaListResponse,

    result,
  );
}

/* =========================================================
   LIST PENDING MEDIA
========================================================= */

export async function listPendingMedia(
  page = 1,
) {
  const result = await mediaRequest(
    "/pending" + queryString(page),
  );

  return parseResponse(
    pendingMediaResponse,

    result,
  );
}

/* =========================================================
   UPLOAD IMAGE
========================================================= */

export async function uploadMedia(
  file: File,
) {
  if (
    !MEDIA_IMAGE_TYPES.some(
      (type) => type === file.type,
    )
  ) {
    throw new ApiFailure(415);
  }

  if (
    file.size === 0 ||
    file.size > MEDIA_MAX_BYTES
  ) {
    throw new ApiFailure(413);
  }

  const result = await mediaRequest(
    "/upload",

    "POST",

    file,
  );

  return parseResponse(
    mediaResponse,

    result,
  ).data;
}

/* =========================================================
   UPDATE IMAGE METADATA
========================================================= */

export async function updateMedia(
  id: string,

  input: MediaMetadataInput,
) {
  const parsed = mediaMetadataInput.safeParse(
    input,
  );

  if (!parsed.success) {
    throw new ApiFailure(422);
  }

  const result = await mediaRequest(
    "/" + validId(id),

    "PATCH",

    parsed.data,
  );

  return parseResponse(
    mediaResponse,

    result,
  ).data;
}

/* =========================================================
   RECOVER PENDING IMAGE
========================================================= */

export async function recoverMedia(
  id: string,
) {
  const result = await mediaRequest(
    "/" + validId(id) + "/recover",

    "POST",

    {},
  );

  return parseResponse(
    mediaResponse,

    result,
  ).data;
}

/* =========================================================
   SAFE USER-FACING ERROR MESSAGES
========================================================= */

export function mediaErrorMessage(
  error: unknown,
): string {
  if (error instanceof ApiFailure) {
    switch (error.status) {
      case 400:
      case 422:
        return "Please check the submitted information.";

      case 401:
        return "Your session has expired.";

      case 403:
        return "You do not have permission to perform this action.";

      case 404:
        return "The requested image could not be found.";

      case 409:
        return "This image has changed. Refresh the library and try again.";

      case 413:
        return "Select an image no larger than 2 MB.";

      case 415:
        return "Only JPEG, PNG and WebP images are supported.";

      case 429:
        return "Too many requests. Please try again later.";

      case 503:
        return "The media service is temporarily unavailable.";
    }
  }

  return "The media request failed. Please try again.";
}
