
import express from "express";
import type {
  Application,
  Request,
  Response,
  NextFunction,
} from "express";

import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import { env } from "./config/env.js";

// Initialize Express application
const app: Application = express();

// Disable framework information
app.disable("x-powered-by");

// Security headers
app.use(helmet());

// Cross-origin configuration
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

// Global API rate limiting
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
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

// Request body parsing
app.use(express.json({ limit: "100kb" }));

app.use(
  express.urlencoded({
    extended: false,
    limit: "100kb",
  }),
);

// Health check endpoint
app.get("/api/v1/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");

  res.status(200).json({
    success: true,
    data: {
      service: "OpenMed API",
      status: "healthy",
      timestamp: new Date().toISOString(),
    },
  });
});

// Unknown route handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "The requested resource was not found.",
    },
  });
});

// Global error handler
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
        : 500;

    if (status === 400 || status === 413) {
      res.status(status).json({
        success: false,
        error: {
          code:
            status === 413
              ? "PAYLOAD_TOO_LARGE"
              : "BAD_REQUEST",
          message:
            status === 413
              ? "Request body is too large."
              : "Invalid request.",
        },
      });

      return;
    }

    console.error("Unhandled application error");

    res.status(500).json({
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
