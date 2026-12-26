
import { createRequire } from "node:module";

import { Router } from "express";
import helmet from "helmet";

import { API_PREFIX, DOC_PATHS } from "../constants/api.constants.js";

import { openapi } from "../config/openapi.js";
import { env } from "../config/env.js";

interface SwaggerUiDist {
  getAbsoluteFSPath(): string;
}

const require = createRequire(import.meta.url);

// Keep a literal package require so serverless bundlers
// can trace and include the runtime dependency.
const swaggerUiDist = require("swagger-ui-dist") as SwaggerUiDist;

const assetRoot = swaggerUiDist.getAbsoluteFSPath();

export const docsRouter: Router = Router();

// Override the global deny-all policy only for the HTML document.
const uiPolicy = helmet.contentSecurityPolicy({
  useDefaults: false,
  directives: {
    defaultSrc: ["'none'"],
    baseUri: ["'none'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    formAction: ["'none'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'"],
    imgSrc: ["'self'", "data:"],
    connectSrc: ["'self'"],
    upgradeInsecureRequests:
      env.NODE_ENV === "production" ? [] : null,
  },
});

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>OpenMed API documentation</title>
  <link rel="stylesheet" href="${API_PREFIX}${DOC_PATHS.CSS}">
  <script defer src="${API_PREFIX}${DOC_PATHS.BUNDLE}"></script>
  <script defer src="${API_PREFIX}${DOC_PATHS.INIT}"></script>
</head>
<body>
  <main id="swagger-ui"></main>
</body>
</html>`;

const init = `SwaggerUIBundle({
  dom_id: "#swagger-ui",
  url: "${API_PREFIX}${DOC_PATHS.SPEC}",
  validatorUrl: null,
  queryConfigEnabled: false,
  supportedSubmitMethods: [],
  persistAuthorization: false
});`;

docsRouter.get(DOC_PATHS.UI, uiPolicy, (_req, res) => {
  res
    .set("Cache-Control", "no-store")
    .type("html")
    .send(html);
});

docsRouter.get(DOC_PATHS.SPEC, (_req, res) => {
  res
    .set("Cache-Control", "no-store")
    .json(openapi);
});

docsRouter.get(DOC_PATHS.INIT, (_req, res) => {
  res
    .type("application/javascript")
    .send(init);
});

// Expose only the two required local files.
docsRouter.get(DOC_PATHS.CSS, (_req, res) => {
  res.sendFile("swagger-ui.css", {
    root: assetRoot,
  });
});

docsRouter.get(DOC_PATHS.BUNDLE, (_req, res) => {
  res.sendFile("swagger-ui-bundle.js", {
    root: assetRoot,
  });
});
