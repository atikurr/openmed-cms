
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

import apiRouter from "./routes/index.js";

// Initialize Express application
const app: Application = express();

// ==========================================
// APPLICATION SECURITY
// ==========================================

// Disable framework information
app.disable("x-powered-by");

// Security headers
app.use(helmet());

// Cross-origin resource sharing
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
// GLOBAL RATE LIMITING
// ==========================================

app.use(
  rateLimit({
    windowMs: RATE_LIMIT_CONSTANTS.WINDOW_MS,

    limit: RATE_LIMIT_CONSTANTS.MAX_REQUESTS,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    message: {
      success: false,
      error: {
        code: "TOO_MANY_REQUESTS",
        message: "Too many requests. Try again later.",
      },
    },
  }),
);

// ==========================================
// REQUEST BODY PARSING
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
  res.status(HTTP_STATUS.NOT_FOUND).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "The requested resource was not found.",
    },
  });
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

    if (
      status === HTTP_STATUS.BAD_REQUEST ||
      status === HTTP_STATUS.PAYLOAD_TOO_LARGE
    ) {
      res.status(status).json({
        success: false,
        error: {
          code:
            status === HTTP_STATUS.PAYLOAD_TOO_LARGE
              ? "PAYLOAD_TOO_LARGE"
              : "BAD_REQUEST",

          message:
            status === HTTP_STATUS.PAYLOAD_TOO_LARGE
              ? "Request body is too large."
              : "Invalid request.",
        },
      });

      return;
    }

    console.error("Unhandled application error");

    res.status(
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    ).json({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    });
  },
);

// Export Express application
export default app;
