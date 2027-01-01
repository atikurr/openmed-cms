import { mock } from "node:test";

import { RateLimitCounter } from "../src/modules/rate-limit/rate-limit.model.js";

type Counter = {
  totalHits: number;
  resetTime: Date;
};

/**
 * Simulate rate limit counter storage within an isolated
 * regression process without performing database operations.
 */
export function simulateRateLimitStorage(): void {
  const counters = new Map<string, Counter>();

  mock.method(
    RateLimitCounter.collection,
    "findOneAndUpdate",
    async (filter: unknown) => {
      if (
        typeof filter !== "object" ||
        filter === null ||
        !("key" in filter) ||
        typeof filter.key !== "string" ||
        !/^[a-f0-9]{64}$/.test(filter.key)
      ) {
        throw new Error("Invalid isolated rate limit key.");
      }

      const key = filter.key;
      const now = Date.now();

      const existing = counters.get(key);

      const counter: Counter =
        existing && existing.resetTime.getTime() > now
          ? {
              totalHits: existing.totalHits + 1,
              resetTime: existing.resetTime,
            }
          : {
              totalHits: 1,
              resetTime: new Date(now + 60_000),
            };

      counters.set(key, counter);

      return {
        totalHits: counter.totalHits,
        resetTime: new Date(counter.resetTime.getTime()),
      };
    },
  );

  // Unexpected write operations must fail instead of
  // reaching the underlying database collection.
  mock.method(RateLimitCounter.collection, "updateOne", async () => {
    throw new Error("Unexpected isolated rate limit update.");
  });

  mock.method(RateLimitCounter.collection, "deleteOne", async () => {
    throw new Error("Unexpected isolated rate limit deletion.");
  });
}
