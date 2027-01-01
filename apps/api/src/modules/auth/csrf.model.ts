
import { Schema, model } from "mongoose";

export const CSRF_MAX_TOKENS = 16;

const csrfEntrySchema = new Schema(
  {
    tokenHash: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    _id: false,
    id: false,
    strict: "throw",
  },
);

const csrfTokenSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      immutable: true,
      match: /^(pre|session):[a-f0-9]{64}$/,
    },

    tokens: {
      type: [csrfEntrySchema],
      required: true,
      select: false,
      default: [],

      validate: {
        validator: (entries: unknown[]) =>
          Array.isArray(entries) &&
          entries.length <= CSRF_MAX_TOKENS,

        message: "Invalid CSRF token storage.",
      },
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    collection: "csrf_tokens",

    timestamps: true,

    strict: "throw",

    versionKey: false,

    autoCreate: false,

    autoIndex: false,
  },
);

csrfTokenSchema.index(
  { key: 1 },
  { unique: true },
);

csrfTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

export const CsrfToken = model(
  "CsrfToken",
  csrfTokenSchema,
);
