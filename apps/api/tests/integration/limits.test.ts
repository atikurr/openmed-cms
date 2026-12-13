import { describe, expect, it } from "vitest";
import request from "supertest";

import app from "../../src/app.js";
import { securityConfig } from "../../src/config/security.js";
import { uuid } from "../helpers.js";

describe("Global rate limit", () => {
  it("enforces the real global limit in an isolated worker", async () => {
    const api = request(app);
    const path = "/api/v1/health";
    const { limit } = securityConfig.rateLimit.global;
    expect(limit).toBe(100);
    for (let index = 0; index < limit; index++) {
      await api.get(path).expect(200).expect("RateLimit", /r=/);
    }
    const res = await api
      .get(path)
      .expect(429)
      .expect("Retry-After", /^\d+$/)
      .expect("Cache-Control", "no-store")
      .expect("X-Request-ID", uuid);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: "TOO_MANY_REQUESTS",
        message: expect.any(String),
      },
    });
  }, 15000);
});
