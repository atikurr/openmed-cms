import { describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { z } from "zod";

import { AppError } from "../../src/errors/app.error.js";
import { normalizeError } from "../../src/errors/error-normalizer.js";
import { validate } from "../../src/middlewares/validate.middleware.js";
import { responseSpy } from "../helpers.js";

import type { Request } from "express";

describe("error normalization", () => {
  it("preserves intentional errors, cause and status defaults", () => {
    const cause = new Error("private");
    const appError = new AppError("Bad", { statusCode: 400, cause });
    expect(normalizeError(appError)).toBe(appError);
    expect(appError.isOperational).toBe(true);
    expect(appError.cause).toBe(cause);
    expect(new AppError("Unexpected")).toMatchObject({
      statusCode: 500,
      isOperational: false,
    });
  });

  const invalidStatusCodes = [399, 600, 400.5, NaN];

  it.each(invalidStatusCodes)("rejects status %s", (statusCode) => {
    expect(() => new AppError("Bad", { statusCode })).toThrow(RangeError);
  });

  const errorMappingCases: Array<
    [input: unknown, statusCode: number, code: string]
  > = [
    [
      new mongoose.Error.CastError("ObjectId", "private", "id"),
      400,
      "BAD_REQUEST",
    ],
    [new mongoose.Error.ValidationError(), 422, "VALIDATION_ERROR"],
    [
      new mongoose.mongo.MongoServerError({ code: 11000, message: "private" }),
      409,
      "DUPLICATE_RESOURCE",
    ],
    [
      new mongoose.mongo.MongoServerError({ code: 12, message: "private" }),
      500,
      "DATABASE_ERROR",
    ],
    [
      new mongoose.mongo.MongoNetworkError("private"),
      503,
      "DATABASE_UNAVAILABLE",
    ],
    [new Error("private"), 500, "INTERNAL_SERVER_ERROR"],
    ["private", 500, "INTERNAL_SERVER_ERROR"],
  ];

  it.each(errorMappingCases)(
    "maps error %# without exposing its message",
    (input, statusCode, code) => {
      const result = normalizeError(input);
      expect(result).toMatchObject({ statusCode, code });
      expect(result.message).not.toContain("private");
    },
  );

  it("maps Zod paths to generic validation details", () => {
    const result = z.object({ id: z.number() }).safeParse({ id: "private" });
    expect(normalizeError(result.error).details).toEqual([
      { field: "id", message: "Invalid field value." },
    ]);
  });
});

describe("validation middleware", () => {
  it("stores parsed input separately", async () => {
    const { res } = responseSpy();
    const next = vi.fn();
    const req = { query: { page: "3" } } as unknown as Request;
    await validate({ query: z.object({ page: z.coerce.number() }) })(
      req,
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith();
    expect(res.locals.validated.query).toEqual({ page: 3 });
    expect(req.query.page).toBe("3");
  });

  it("collects invalid parameters, query and body without values", async () => {
    const { res } = responseSpy();
    const next = vi.fn();
    const schema = z.object({ id: z.number() });
    await validate({ params: schema, query: schema, body: schema })(
      { params: {}, query: {}, body: { id: "private" } } as Request,
      res,
      next,
    );
    expect(next.mock.calls[0]?.[0]).toMatchObject({
      statusCode: 422,
      details: ["params", "query", "body"].map((key) => ({
        field: key + ".id",
        message: "Invalid field value.",
      })),
    });
    expect(res.locals.validated).toBeUndefined();
  });
});
