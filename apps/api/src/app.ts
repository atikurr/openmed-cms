
import express from "express";

import type {
  Application,
  Request,
  Response,
  NextFunction,
} from "express";

import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

import { env } from "./config/env.js";

import {
  APP_CONSTANTS,
  HTTP_STATUS,
  RATE_LIMIT_CONSTANTS,
} from "./constants/app.constants.js";

import { sendError } from "./utils/api-response.js";

import apiRouter from "./routes/index.js";

// ==========================================
// INITIALIZE APPLICATION
// ==========================================

const app: Application = express();

app.disable("x-powered-by");

// ==========================================
// SECURITY HEADERS
// ==========================================

app.use(helmet());

// ==========================================
// CORS CONFIGURATION
// ==========================================

app.use(
  cors({
    origin: env.CLIENT_URL,

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
    ],
  }),
);

// ==========================================
// GLOBAL RATE LIMITER
// ==========================================

app.use(
  rateLimit({
    windowMs: RATE_LIMIT_CONSTANTS.WINDOW_MS,

    limit: RATE_LIMIT_CONSTANTS.MAX_REQUESTS,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    handler: (_req, res): void => {
      sendError(
        res,
        HTTP_STATUS.TOO_MANY_REQUESTS,
        "TOO_MANY_REQUESTS",
        "Too many requests. Try again later.",
      );
    },
  }),
);

// ==========================================
// REQUEST BODY PARSERS
// ==========================================

app.use(
  express.json({
    limit: APP_CONSTANTS.BODY_LIMIT,
  }),
);

app.use(
  express.urlencoded({
    extended: false,
    limit: APP_CONSTANTS.BODY_LIMIT,
  }),
);

// ==========================================
// VERSIONED API ROUTES
// ==========================================

app.use(APP_CONSTANTS.API_PREFIX, apiRouter);

// ==========================================
// NOT FOUND HANDLER
// ==========================================

app.use((_req: Request, res: Response): void => {
  sendError(
    res,
    HTTP_STATUS.NOT_FOUND,
    "NOT_FOUND",
    "The requested resource was not found.",
  );
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error
        ? error.status
        : HTTP_STATUS.INTERNAL_SERVER_ERROR;

    if (status === HTTP_STATUS.BAD_REQUEST) {
      sendError(
        res,
        HTTP_STATUS.BAD_REQUEST,
        "BAD_REQUEST",
        "Invalid request.",
      );

      return;
    }

    if (status === HTTP_STATUS.PAYLOAD_TOO_LARGE) {
      sendError(
        res,
        HTTP_STATUS.PAYLOAD_TOO_LARGE,
        "PAYLOAD_TOO_LARGE",
        "Request body is too large.",
      );

      return;
    }

    console.error("Unhandled application error");

    sendError(
      res,
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred.",
    );
  },
);

// ==========================================
// EXPORT APPLICATION
// ==========================================

export default app;
