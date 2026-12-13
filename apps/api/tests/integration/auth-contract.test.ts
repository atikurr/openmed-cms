import { randomBytes } from "node:crypto";

import express from "express";
import { Types } from "mongoose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import app from "../../src/app.js";
import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import { requestIdMiddleware } from "../../src/middlewares/request-id.middleware.js";
import { recordAttempt } from "../../src/modules/auth/auth.audit.js";
import { lookupCredential } from "../../src/modules/auth/auth.repository.js";
import { createAuthRouter } from "../../src/modules/auth/auth.routes.js";
import { hashPassword } from "../../src/modules/auth/password.js";

vi.mock("../../src/modules/auth/auth.repository.js", () => ({
  lookupCredential: vi.fn(),
}));
vi.mock("../../src/modules/auth/auth.audit.js", () => ({
  recordAttempt: vi.fn(),
}));

const input = {
  email: "synthetic@example.test",
  password: randomBytes(24).toString("hex"),
};
const path = "/api/v1/auth/login";
const harness = express();
harness.use(requestIdMiddleware, express.json());
harness.use("/api/v1/auth", createAuthRouter());
harness.use(errorMiddleware);

describe("Unpublished login contract", () => {
  it("leaves the real application route unavailable", async () => {
    await request(app).post(path).send(input).expect(404);
    expect(lookupCredential).not.toHaveBeenCalled();
  });

  it("rejects privilege assignment before touching credentials", async () => {
    const response = await request(harness)
      .post(path)
      .send({ ...input, status: "active" })
      .expect(400);
    expect(response.body.error.code).toBe("INVALID_REQUEST");
    expect(lookupCredential).not.toHaveBeenCalled();
  });

  it("gives no authority to password checks and correlates safe history", async () => {
    const id = new Types.ObjectId();
    const account = {
      id,
      hash: await hashPassword(input.password),
      active: true,
      version: 1,
    };
    const cases = [
      { account: null, verified: false },
      { account: { ...account, active: false }, verified: false },
      { account: { ...account, hash: "bad" }, verified: false },
      { account, verified: false },
      { account, verified: true },
    ];
    for (const scenario of cases) {
      vi.mocked(lookupCredential).mockResolvedValueOnce(scenario.account);
      const body =
        scenario.account === account && !scenario.verified
          ? { ...input, password: input.password + "!" }
          : input;
      const response = await request(harness).post(path).send(body).expect(401);
      expect(response.body).toEqual({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials." },
      });
      expect(response.headers["set-cookie"]).toBeUndefined();
      expect(recordAttempt).toHaveBeenLastCalledWith(
        response.headers["x-request-id"],
        scenario.account?.id,
        scenario.verified,
      );
    }
  });

  it("sanitizes database errors and fails closed when audit fails", async () => {
    vi.mocked(lookupCredential)
      .mockRejectedValueOnce(new Error(input.password))
      .mockResolvedValueOnce(null);
    vi.mocked(recordAttempt).mockRejectedValueOnce(new Error(input.email));
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await request(harness)
        .post(path)
        .send(input)
        .expect(503);
      expect(response.body.error.code).toBe("SERVICE_UNAVAILABLE");
      expect(response.text).not.toContain(input.password);
      expect(response.text).not.toContain(input.email);
    }
  });

  it("limits attempts before credential work", async () => {
    for (let attempt = 0; attempt <= 10; attempt++) {
      const response = await request(harness).post(path).send({});
      if (response.status === 429) {
        expect(response.body.error.code).toBe("TOO_MANY_REQUESTS");
        expect(lookupCredential).not.toHaveBeenCalled();
        return;
      }
      expect(response.status).toBe(400);
    }
    throw new Error("Missing throttle");
  });
});
