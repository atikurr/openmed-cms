import assert from "node:assert/strict";

export function assertRecord(
  value: unknown,
): asserts value is Record<string, unknown> {
  assert.ok(
    value !== null && typeof value === "object" && !Array.isArray(value),
  );
}
