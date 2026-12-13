import express from "express";

import { API_NAMESPACES } from "./constants/api.constants.js";
import { APP_CONSTANTS } from "./constants/app.constants.js";

import { loggerMiddleware } from "./middlewares/logger.middleware.js";
import { securityConfig } from "./config/security.js";
import { requestIdMiddleware } from "./middlewares/request-id.middleware.js";
import { helmetMiddleware } from "./middlewares/helmet.middleware.js";
import { corsMiddleware } from "./middlewares/cors.middleware.js";
import { globalRateLimiter } from "./middlewares/rate-limit.middleware.js";
import { contentTypeMiddleware } from "./middlewares/content-type.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import apiRouter from "./routes/index.js";

import type { Application } from "express";

function createApplication(localAuth?: express.Router): Application {
  const app: Application = express();

  app.disable("x-powered-by");

  app.set("trust proxy", securityConfig.proxy.trustProxy);

  // Correlate security rejections before any middleware can end a request.
  app.use(requestIdMiddleware);
  app.use(loggerMiddleware);
  app.use(helmetMiddleware);

  app.use((_req, res, next): void => {
    res.vary("Origin");
    next();
  });

  app.use(corsMiddleware);
  app.use(globalRateLimiter);
  app.use(contentTypeMiddleware);

  app.use(
    express.json({
      limit: securityConfig.body.limit,
      strict: true,
      inflate: false,
      type: "application/json",
    }),
  );

  if (localAuth)
    app.use(APP_CONSTANTS.API_PREFIX + API_NAMESPACES.AUTH, localAuth);
  app.use(APP_CONSTANTS.API_PREFIX, apiRouter);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

export async function createDisposableApplication(
  config: unknown,
  replica: string,
  owned: () => void,
) {
  if (!securityConfig.environment.isTest || process.env.NODE_ENV !== "test")
    throw new Error("Local authentication unavailable");
  const { localAuthentication } = await import("./modules/auth/local.js");
  return createApplication(localAuthentication(config, replica, owned));
}

export default createApplication();
