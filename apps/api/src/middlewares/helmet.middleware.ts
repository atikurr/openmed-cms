

import helmet from "helmet";

import { securityConfig } from "../config/security.js";

// ==========================================
// ENVIRONMENT-BASED SECURITY HEADERS
// ==========================================

const { isProduction } = securityConfig.environment;
const { hsts } = securityConfig.headers;

// ==========================================
// HELMET SECURITY MIDDLEWARE
// ==========================================

export const helmetMiddleware = helmet({
  // Content Security Policy
  contentSecurityPolicy: {
    useDefaults: false,

    directives: {
      defaultSrc: ["'none'"],

      baseUri: ["'none'"],

      objectSrc: ["'none'"],

      frameAncestors: ["'none'"],

      formAction: ["'none'"],

      scriptSrc: ["'none'"],

      styleSrc: ["'none'"],

      imgSrc: ["'none'"],

      upgradeInsecureRequests: isProduction
        ? []
        : null,
    },
  },

  // HTTP Strict Transport Security
  strictTransportSecurity: hsts.enabled
    ? {
        maxAge: hsts.maxAge,

        includeSubDomains: hsts.includeSubDomains,

        preload: hsts.preload,
      }
    : false,

  // Cross-origin security
  crossOriginOpenerPolicy: {
    policy: "same-origin",
  },

  crossOriginResourcePolicy: {
    policy: "same-origin",
  },

  crossOriginEmbedderPolicy: false,

  originAgentCluster: true,

  // Referrer protection
  referrerPolicy: {
    policy: "no-referrer",
  },

  // Clickjacking protection
  xFrameOptions: {
    action: "deny",
  },

  // MIME sniffing protection
  xContentTypeOptions: true,

  // DNS prefetch protection
  xDnsPrefetchControl: {
    allow: false,
  },

  // Additional security headers
  xDownloadOptions: true,

  xPermittedCrossDomainPolicies: {
    permittedPolicies: "none",
  },

  xPoweredBy: true,

  xXssProtection: true,
});
