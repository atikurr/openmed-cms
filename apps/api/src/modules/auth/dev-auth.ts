
import { Router } from "express";

import { securityConfig } from "../../config/security.js";

import { adminRouter } from "./admin.routes.js";
import { developmentAuthConfig } from "./development.config.js";
import { developmentMfaPolicy } from "./mfa.policy.js";
import { mfaVault } from "./mfa.crypto.js";
import { developmentMfa } from "./mfa.service.js";
import { sessionCookie } from "./session.cookie.js";
import { developmentSessions } from "./session.service.js";

export function developmentAuthentication(): Router {
  const config = developmentAuthConfig();

  if (
    process.env.NODE_ENV !== "development" ||
    securityConfig.environment.isTest ||
    securityConfig.cors.allowedOrigins.length !== 1 ||
    securityConfig.cors.allowedOrigins[0] !== config.origin
  ) {
    throw new Error(
      "Invalid development authentication environment",
    );
  }

  const policy = developmentMfaPolicy();

  const router = Router();

  const protectedPaths = [
    "/auth",
    "/admin/catalog",
    "/admin/pages",
    "/admin/dashboard",
    "/admin/news",
    "/public",
  ];

  router.use(protectedPaths, (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");

    config.guard();
    policy.guard();

    const remoteAddress = req.socket.remoteAddress ?? "";

    const loopbackAddresses = [
      "127.0.0.1",
      "::1",
      "::ffff:127.0.0.1",
    ];

    if (!loopbackAddresses.includes(remoteAddress)) {
      res.sendStatus(403);
      return;
    }

    next();
  });

  const vault = mfaVault(
    config.key,
    config.version,
  );

  router.use(
    "/auth",
    adminRouter(
      developmentMfa(vault),
      developmentSessions(),
      sessionCookie("development", config.origin),
      config.origin,
      router,
    ),
  );

  return router;
}
