
import { Schema, model } from "mongoose";

import {
  createdAt,
  credentialVersion,
  protectReads,
  schemaOptions,
  userRef,
  valid,
} from "./auth.schema.js";

import {
  email,
  tokenDigest,
} from "./auth.validation.js";

const emailVerificationSchema = new Schema(
  {
    userId: userRef,

    email: {
      type: String,
      required: true,
      immutable: true,
      validate: valid(email),
    },

    tokenHash: {
      type: String,
      required: true,
      immutable: true,
      select: false,
      validate: valid(tokenDigest),
    },

    credentialVersion,

    createdAt,

    expiresAt: {
      type: Date,
      required: true,
      immutable: true,
    },

    consumedAt: Date,

    revokedAt: Date,
  },
  {
    ...schemaOptions,
    collection: "emailVerifications",
    optimisticConcurrency: true,
  },
);

emailVerificationSchema.pre(
  "validate",
  function () {
    if (this.expiresAt <= this.createdAt) {
      this.invalidate(
        "expiresAt",
        "Invalid verification deadline",
      );
    }

    if (
      this.consumedAt &&
      (
        this.consumedAt < this.createdAt ||
        this.consumedAt >= this.expiresAt
      )
    ) {
      this.invalidate(
        "consumedAt",
        "Consumption outside verification lifetime",
      );
    }

    if (
      this.revokedAt &&
      this.revokedAt < this.createdAt
    ) {
      this.invalidate(
        "revokedAt",
        "Invalid revocation timestamp",
      );
    }

    if (this.consumedAt && this.revokedAt) {
      this.invalidate(
        "consumedAt",
        "Revoked verification cannot be consumed",
      );
    }
  },
);

emailVerificationSchema.index(
  { tokenHash: 1 },
  { unique: true },
);

emailVerificationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

emailVerificationSchema.index({
  userId: 1,
  consumedAt: 1,
  revokedAt: 1,
});

emailVerificationSchema.plugin(
  protectReads,
  [
    "tokenHash",
    "credentialVersion",
  ],
);

export const EmailVerification = model(
  "EmailVerification",
  emailVerificationSchema,
);
