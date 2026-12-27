import express from "express";

import { APP_CONSTANTS } from "./constants/app.constants.js";

import { loggerMiddleware } from "./middlewares/logger.middleware.js";
import { securityConfig } from "./config/security.js";
import { requestIdMiddleware } from "./middlewares/request-id.middleware.js";
import { helmetMiddleware } from "./middlewares/helmet.middleware.js";
import { corsMiddleware } from "./middlewares/cors.middleware.js";
import {
  createRateLimiter,
  globalRateLimiter,
} from "./middlewares/rate-limit.middleware.js";
import { contentTypeMiddleware } from "./middlewares/content-type.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import apiRouter from "./routes/index.js";
import { connectDatabase } from "./config/database.js";

import type { Application, RequestHandler } from "express";

const DISPOSABLE_GLOBAL_REQUEST_LIMIT = 1000;

function createApplication(
  localAuth?: express.Router,
  rateLimiter: RequestHandler = globalRateLimiter,
): Application {
  const app: Application = express();

  app.disable("x-powered-by");

    app.set(
    "trust proxy",
    process.env.VERCEL ? 1 : securityConfig.proxy.trustProxy,
  );

  app.use(requestIdMiddleware);
  app.use(loggerMiddleware);
  app.use(helmetMiddleware);

  app.use((_req, res, next): void => {
    res.vary("Origin");
    next();
  });

  app.use(corsMiddleware);
  app.use(rateLimiter);
  app.use(contentTypeMiddleware);

  app.use(
    express.json({
      limit: securityConfig.body.limit,
      strict: true,
      inflate: false,
      type: "application/json",
    }),
  );

  if (localAuth) {
    app.use(APP_CONSTANTS.API_PREFIX, localAuth);
  }
    // Vercel may load this file directly, so connect here.
  app.use(async (_req, _res, next): Promise<void> => {
    if (process.env.VERCEL) {
      try {
        await connectDatabase();
      } catch {
        // connectDatabase already logs the failure.
      }
    }

    next();
  });

  app.use(APP_CONSTANTS.API_PREFIX, apiRouter);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

export async function createDevelopmentApplication(): Promise<Application> {
  if (
    process.env.NODE_ENV !== "development" ||
    securityConfig.environment.isTest ||
    process.env.OPENMED_DEV_AUTH_ENABLED !== "true"
  ) {
    throw new Error("Development authentication unavailable");
  }

  const { developmentAuthentication } =
    await import("./modules/auth/dev-auth.js");

  const localAuth = developmentAuthentication();

  return createApplication(localAuth);
}

export async function createDisposableApplication(
  config: unknown,
  replica: string,
  owned: () => void,
): Promise<Application> {
  if (!securityConfig.environment.isTest || process.env.NODE_ENV !== "test") {
    throw new Error("Local authentication unavailable");
  }

  const { disposableGuard } = await import("./modules/auth/disposable.js");

  const { localAuthentication } = await import("./modules/auth/local.js");

  const guard = disposableGuard(replica, owned);

  guard();

  const localAuth = localAuthentication(config, replica, owned);

  const disposableRateLimiter = createRateLimiter(
    {
      ...securityConfig.rateLimit.global,
      limit: DISPOSABLE_GLOBAL_REQUEST_LIMIT,
    },
    "disposable-global-api",
  );

  // Keep the test request budget isolated from the development API.
  const guardedRateLimiter: RequestHandler = (req, res, next): void => {
    guard();

    if (
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress ?? "",
      )
    ) {
      res.setHeader("Cache-Control", securityConfig.headers.cacheControl);

      res.sendStatus(403);
      return;
    }

    disposableRateLimiter(req, res, next);
  };

  return createApplication(localAuth, guardedRateLimiter);
}

export default createApplication();
