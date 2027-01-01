
import { Router } from "express";

import { env } from "../../config/env.js";
import { securityConfig } from "../../config/security.js";

import {
  productionDatabaseGuard,
} from "../../config/production-database.guard.js";

import { adminRouter } from "./admin.routes.js";

import {
  productionAuthConfig,
} from "./production.config.js";

import {
  productionMfaPolicy,
} from "./mfa.policy.js";

import { mfaVault } from "./mfa.crypto.js";

import {
  productionMfa,
} from "./mfa.service.js";

import {
  sessionCookie,
} from "./session.cookie.js";

import {
  productionSessions,
} from "./session.service.js";

export function productionAuthentication(): Router {
  const config = productionAuthConfig();

  if (
    env.NODE_ENV !== "production" ||
    process.env.NODE_ENV !== "production" ||
    process.env.OPENMED_DEV_AUTH_ENABLED === "true" ||
    securityConfig.environment.isTest ||
    securityConfig.cors.allowedOrigins.length !== 1 ||
    securityConfig.cors.allowedOrigins[0] !==
      config.origin
  ) {
    throw new Error(
      "Invalid production authentication environment",
    );
  }

  config.guard();

  const policy = productionMfaPolicy();

  const router = Router();

  const protectedPaths = [
    "/auth",
    "/admin/catalog",
    "/admin/pages",
    "/admin/dashboard",
    "/admin/news",
    "/public",
  ];

  router.use(
    protectedPaths,
    (_req, res, next) => {
      res.setHeader(
        "Cache-Control",
        "no-store",
      );

      config.guard();

      policy.guard();

      const databaseGuard =
        productionDatabaseGuard();

      databaseGuard();

      next();
    },
  );

  const vault = mfaVault(
    config.key,
    config.version,
  );

  const sessions = productionSessions();

  const cookie = sessionCookie(
    "production",
    config.origin,
  );

  router.use(
    "/auth",
    adminRouter(
      productionMfa(vault),
      sessions,
      cookie,
      config.origin,
      router,
    ),
  );

  return router;
}
