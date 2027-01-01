
import { Schema, model } from "mongoose";

const rateLimitSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      immutable: true,
      match: /^[a-f0-9]{64}$/,
    },

    totalHits: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Invalid request counter.",
      },
    },

    resetTime: {
      type: Date,
      required: true,
    },
  },
  {
    collection: "rate_limit_counters",
    timestamps: true,
    strict: "throw",
    versionKey: false,
  },
);

rateLimitSchema.index(
  { key: 1 },
  { unique: true },
);

rateLimitSchema.index(
  { resetTime: 1 },
  { expireAfterSeconds: 0 },
);

export const RateLimitCounter = model(
  "RateLimitCounter",
  rateLimitSchema,
);
