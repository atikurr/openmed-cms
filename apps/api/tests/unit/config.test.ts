import { pino } from "pino";
import { describe, expect, it } from "vitest";

import { env, envSchema } from "../../src/config/env.js";
import { securityConfig } from "../../src/config/security.js";
import { loggerOptions } from "../../src/config/logger.js";

const settings = { MONGODB_URI: "mongodb://127.0.0.1:1" };

describe("Environment validation", () => {
  const invalidSettings = [
    { CLIENT_URL: "invalid" },
    { CLIENT_URL: "https://example.test/path" },
    { NODE_ENV: "production", CLIENT_URL: "http://example.test" },
    { LOG_LEVEL: "verbose" },
    { PORT: "0" },
    { PORT: "65536" },
    { MONGODB_URI: "https://example.test" },
    { API_DOCS_ENABLED: "yes" },
  ];

  it.each(invalidSettings)("rejects invalid settings %#", (input) => {
    expect(envSchema.safeParse({ ...settings, ...input }).success).toBe(false);
  });

  it("selects secure environment defaults", () => {
    expect(env.NODE_ENV).toBe("test");
    expect(env.API_DOCS_ENABLED).toBe(false);
    expect(envSchema.parse(settings).API_DOCS_ENABLED).toBe(true);
    expect(
      envSchema.parse({
        ...settings,
        MONGODB_DB_NAME: "openmed_cms_production",
        NODE_ENV: "production",
        CLIENT_URL: "https://example.test",
      }).API_DOCS_ENABLED,
    ).toBe(false);
    expect(securityConfig.proxy.trustProxy).toBe(false);
    expect(securityConfig.cors.allowedOrigins).toEqual([
      "https://example.test",
    ]);
    expect(securityConfig.cors.exposedHeaders).toContain("X-Request-ID");
    expect(securityConfig.rateLimit.auth.limit).toBeLessThan(
      securityConfig.rateLimit.global.limit,
    );
    expect(securityConfig.body.limit).toBe("100kb");
  });
});

describe("Structured logging", () => {
  it("serializes only safe fields for messages, raw errors and child bindings", () => {
    const marker = "SYNTHETIC_PRIVATE";
    const err = Object.assign(new Error(marker), {
      code: "EACCES",
      cause: new Error(marker),
    });
    const output: string[] = [];
    const logger = pino(
      { ...loggerOptions, level: "info" },
      {
        write: (line) => {
          output.push(line);
        },
      },
    );
    logger.error(err);
    logger.child({ req: { headers: { authorization: marker } } }).error(
      {
        err,
        password: marker,
        token: marker,
        body: marker,
        route: marker,
        requestId: marker,
      },
      marker,
    );
    expect(output).toHaveLength(2);
    for (const line of output) {
      expect(line).not.toContain(marker);
      expect(JSON.parse(line).err).toEqual({ code: "EACCES" });
    }
  });
});
