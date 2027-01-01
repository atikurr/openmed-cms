import { createHash } from "node:crypto";

import { AppError } from "../../errors/app.error.js";

import { RateLimitCounter } from "./rate-limit.model.js";

import type { Store, Options, ClientRateLimitInfo } from "express-rate-limit";

function storageUnavailable() {
  return new AppError("Service temporarily unavailable.", {
    statusCode: 503,
    code: "SERVICE_UNAVAILABLE",
    isOperational: true,
  });
}

function duplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export class MongoRateLimitStore implements Store {
  public readonly localKeys = false;

  public readonly prefix: string;

  private windowMs = 0;

  constructor(identifier: string) {
    if (!/^[a-z0-9-]{1,80}$/.test(identifier)) {
      throw new Error("Invalid rate limit identifier.");
    }

    this.prefix = identifier + ":";
  }

  public init(options: Options): void {
    if (!Number.isSafeInteger(options.windowMs) || options.windowMs <= 0) {
      throw new Error("Invalid rate limit window.");
    }

    this.windowMs = options.windowMs;
  }

  private key(value: string): string {
    return createHash("sha256").update(this.prefix).update(value).digest("hex");
  }

  public async increment(value: string): Promise<ClientRateLimitInfo> {
    if (this.windowMs <= 0) {
      throw storageUnavailable();
    }

    const key = this.key(value);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const now = new Date();

      const resetTime = new Date(now.getTime() + this.windowMs);

      try {
        const record = await RateLimitCounter.collection.findOneAndUpdate(
          { key },
          [
            {
              $set: {
                key: { $literal: key },

                totalHits: {
                  $cond: [
                    {
                      $gt: ["$resetTime", now],
                    },
                    {
                      $add: [
                        {
                          $ifNull: ["$totalHits", 0],
                        },
                        1,
                      ],
                    },
                    1,
                  ],
                },

                resetTime: {
                  $cond: [
                    {
                      $gt: ["$resetTime", now],
                    },
                    "$resetTime",
                    resetTime,
                  ],
                },

                createdAt: {
                  $ifNull: ["$createdAt", now],
                },

                updatedAt: now,
              },
            },
          ],
          {
            upsert: true,
            returnDocument: "after",
            includeResultMetadata: false,
            maxTimeMS: 2000,
          },
        );

        if (
          !record ||
          !Number.isSafeInteger(record.totalHits) ||
          record.totalHits < 1 ||
          !(record.resetTime instanceof Date) ||
          !Number.isFinite(record.resetTime.getTime())
        ) {
          throw storageUnavailable();
        }

        return {
          totalHits: record.totalHits,
          resetTime: record.resetTime,
        };
      } catch (error) {
        if (duplicateKey(error) && attempt < 2) {
          continue;
        }

        throw storageUnavailable();
      }
    }

    throw storageUnavailable();
  }

  public async decrement(value: string): Promise<void> {
    try {
      const now = new Date();

      await RateLimitCounter.collection.updateOne(
        {
          key: this.key(value),
          resetTime: { $gt: now },
          totalHits: { $gt: 0 },
        },
        {
          $inc: {
            totalHits: -1,
          },
          $set: {
            updatedAt: now,
          },
        },
        {
          maxTimeMS: 2000,
        },
      );
    } catch {
      throw storageUnavailable();
    }
  }

  public async resetKey(value: string): Promise<void> {
    try {
      await RateLimitCounter.collection.deleteOne(
        {
          key: this.key(value),
        },
        {
          maxTimeMS: 2000,
        },
      );
    } catch {
      throw storageUnavailable();
    }
  }
}
