import { describe, expect, it } from "vitest";

import {
  sendSuccess,
  sendCreated,
  sendError,
  sendNoContent,
  sendPaginated,
} from "../../src/utils/api-response.js";
import {
  createPaginationMeta,
  getPaginationOptions,
} from "../../src/utils/pagination.js";
import { responseSpy } from "../helpers.js";

describe("API response contract", () => {
  it("keeps optional messages out of ordinary success and includes them on creation", () => {
    const { res, calls } = responseSpy();
    sendSuccess(res, { id: 1 });
    expect(calls.status).toHaveBeenCalledWith(200);
    expect(calls.json.mock.calls[0]?.[0]).toStrictEqual({
      success: true,
      data: { id: 1 },
    });
    sendCreated(res, 2, "Created");
    expect(calls.status).toHaveBeenLastCalledWith(201);
    expect(calls.json).toHaveBeenLastCalledWith({
      success: true,
      data: 2,
      message: "Created",
    });
  });

  it("includes details only for nonempty validation errors", () => {
    const { res, calls } = responseSpy();
    sendError(res, 400, "BAD_REQUEST", "Invalid", []);
    expect(calls.json).toHaveBeenCalledWith({
      success: false,
      error: { code: "BAD_REQUEST", message: "Invalid" },
    });
    const details = [{ field: "body", message: "Required" }];
    sendError(res, 422, "VALIDATION_ERROR", "Invalid", details);
    expect(calls.status).toHaveBeenLastCalledWith(422);
    expect(calls.json).toHaveBeenLastCalledWith({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid", details },
    });
  });

  it("sends 204 without JSON", () => {
    const { res, calls } = responseSpy();
    sendNoContent(res);
    expect(calls.status).toHaveBeenCalledWith(204);
    expect(calls.end).toHaveBeenCalledOnce();
    expect(calls.json).not.toHaveBeenCalled();
  });

  it("preserves pagination and the response envelope", () => {
    const { res, calls } = responseSpy();
    const pagination = createPaginationMeta(21, 2, 10);
    sendPaginated(res, [1], pagination, "OK");
    expect(calls.json).toHaveBeenCalledWith({
      success: true,
      data: [1],
      message: "OK",
      pagination,
    });
    expect(pagination).toEqual({
      total: 21,
      totalPages: 3,
      page: 2,
      limit: 10,
      hasPreviousPage: true,
      hasNextPage: true,
    });
  });
});

describe("pagination", () => {
  const invalidPaginationValues = [
    null,
    -1,
    0,
    "1.5",
    " 5",
    "1e2",
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ];

  it.each(invalidPaginationValues)("normalizes invalid input %s", (value) => {
    expect(getPaginationOptions(value, value)).toEqual({
      page: 1,
      limit: 10,
      skip: 0,
    });
  });

  it("bounds offsets and accepts decimal integer strings", () => {
    expect(getPaginationOptions("2", "25")).toEqual({
      page: 2,
      limit: 25,
      skip: 25,
    });
    expect(getPaginationOptions(10001, 101)).toEqual({
      page: 10000,
      limit: 100,
      skip: 999900,
    });
  });

  it("never advertises a page beyond the cap, even when more records exist", () => {
    expect(createPaginationMeta(10001, 9999, 1).hasNextPage).toBe(true);
    for (const page of [10000, 10001]) {
      expect(createPaginationMeta(10001, page, 1)).toMatchObject({
        page: 10000,
        total: 10001,
        totalPages: 10001,
        hasNextPage: false,
        hasPreviousPage: true,
      });
    }
  });

  it("handles empty sets and rejects invalid counts", () => {
    expect(createPaginationMeta(0, 1, 10)).toMatchObject({
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });
    for (const count of [-1, 1.2, Infinity])
      expect(() => createPaginationMeta(count, 1, 10)).toThrow(RangeError);
  });
});
