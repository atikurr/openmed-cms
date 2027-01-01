
import { Router } from "express";
import { z } from "zod";

import { securityConfig } from "../../config/security.js";

import { adminRouter } from "./admin.routes.js";
import { disposableGuard } from "./disposable.js";
import { mfaVault } from "./mfa.crypto.js";
import { disposableMfa } from "./mfa.service.js";
import { sessionCookie } from "./session.cookie.js";
import { disposableSessions } from "./session.service.js";

const configuration = z.strictObject({
  mode: z.literal("disposable"),
  origin: z.literal("http://localhost:3000"),
  key: z
    .instanceof(Buffer)
    .refine((key) => key.length === 32 && key.some(Boolean)),
  version: z.number().int().positive(),
});

export function localAuthentication(
  input: unknown,
  replica: string,
  owned: () => void,
): Router {
  const parsed = configuration.safeParse(input);

  if (
    !parsed.success ||
    !securityConfig.environment.isTest ||
    securityConfig.cors.allowedOrigins.length !== 1 ||
    securityConfig.cors.allowedOrigins[0] !== parsed.data.origin
  ) {
    throw new Error(
      "Invalid local authentication configuration",
    );
  }

  const {
    origin,
    key,
    version,
  } = parsed.data;

  const guard = disposableGuard(replica, owned);

  const router = Router();

  router.use(
    [
      "/auth",
      "/admin/catalog",
      "/admin/pages",
      "/admin/dashboard",
      "/admin/news",
      "/public",
    ],
    (req, res, next) => {
      res.setHeader("Cache-Control", "no-store");

      guard();

      if (
        ![
          "127.0.0.1",
          "::1",
          "::ffff:127.0.0.1",
        ].includes(req.socket.remoteAddress ?? "")
      ) {
        res.sendStatus(403);
        return;
      }

      next();
    },
  );

  router.use(
    "/auth",
    adminRouter(
      disposableMfa(
        replica,
        owned,
        mfaVault(key, version),
      ),
      disposableSessions(replica, owned),
      sessionCookie("development", origin),
      origin,
      router,
    ),
  );

  return router;
}
