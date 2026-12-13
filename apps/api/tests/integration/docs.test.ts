import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { databaseFixture } from "../database-fixture.js";

describe("OpenAPI exposure", () => {
  const documentationDefaults = [
    ["development", 200],
    ["production", 404],
  ] as const;

  it.each(documentationDefaults)(
    "uses %s documentation defaults and keeps global CSP",
    async (mode, status) => {
      vi.resetModules();
      vi.stubEnv("NODE_ENV", mode);
      for (const [key, value] of Object.entries(databaseFixture(mode))) {
        vi.stubEnv(key, value);
      }
      const { default: app } = await import("../../src/app.js");
      const api = request(app);
      await api
        .get("/api/v1/docs")
        .expect(status)
        .expect(
          "Content-Security-Policy",
          status === 200 ? /script-src 'self'/ : /script-src 'none'/,
        );
      const spec = await api
        .get("/api/v1/openapi.json")
        .expect(status)
        .expect("Content-Security-Policy", /script-src 'none'/);
      if (status === 200) {
        expect(Object.keys(spec.body.paths).sort()).toEqual([
          "/api/v1/health",
          "/api/v1/health/ready",
        ]);
        expect(
          spec.body.components.schemas.Readiness.properties.data.required.sort(),
        ).toEqual(["database", "service", "status", "timestamp"]);
      } else {
        expect(spec.body.error.code).toBe("NOT_FOUND");
      }
      await api
        .get("/api/v1/health")
        .expect(200)
        .expect("Content-Security-Policy", /script-src 'none'/);
    },
  );
});
