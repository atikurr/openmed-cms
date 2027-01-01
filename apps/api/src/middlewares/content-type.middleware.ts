
import { APP_CONSTANTS } from "../constants/app.constants.js";
import { ERROR_CODES } from "../constants/error.constants.js";

import { AppError } from "../errors/app.error.js";

import type { RequestHandler } from "express";

/* =========================================================
   EXACT MEDIA UPLOAD ENDPOINT
========================================================= */

const mediaUploadPath =
  `${APP_CONSTANTS.API_PREFIX}/admin/media/upload`;

const supportedImageTypes = [
  "image/jpeg",

  "image/png",

  "image/webp",
];

/* =========================================================
   REQUEST CONTENT TYPE POLICY
========================================================= */

export const contentTypeMiddleware: RequestHandler = (
  req,
  _res,
  next,
): void => {
  const contentLength = req.headers["content-length"];

  const transferEncoding =
    req.headers["transfer-encoding"];

  const hasBody =
    transferEncoding !== undefined ||
    (
      contentLength !== undefined &&
      Number(contentLength) > 0
    );

  // Allow requests without a body.
  if (!hasBody) {
    next();

    return;
  }

  /* -----------------------------------------------------
     RESTRICTED MEDIA UPLOAD EXCEPTION

     Authentication, CSRF, permissions, rate limiting
     and raw body limits are enforced by the media router.
  ----------------------------------------------------- */

  if (
    req.method === "POST" &&
    req.path === mediaUploadPath &&
    req.is(supportedImageTypes)
  ) {
    next();

    return;
  }

  /* -----------------------------------------------------
     EXISTING JSON REQUEST POLICY
  ----------------------------------------------------- */

  if (req.is("application/json")) {
    next();

    return;
  }

  next(
    new AppError(
      "Only application/json request bodies are supported.",
      {
        statusCode: 415,

        code: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,

        isOperational: true,
      },
    ),
  );
};
