import { Schema, model } from "mongoose";

import {
  createdAt,
  credentialVersion,
  protectReads,
  schemaOptions,
  userRef,
  valid,
} from "./auth.schema.js";
import { argon2id, deviceClasses, tokenDigest } from "./auth.validation.js";

const tokenHash = {
  type: String,
  required: true,
  select: false,
  validate: valid(tokenDigest),
} as const;

const sessionSchema = new Schema(
  {
    userId: userRef,
    tokenHash,
    createdAt,
    lastActivityAt: { type: Date, required: true, default: Date.now },
    idleExpiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true, immutable: true },
    revokedAt: Date,
    // Missing assurance can never satisfy the disposable session verifier.
    assurance: {
      type: String,
      enum: ["synthetic-mfa", "totp", "recovery"],
      immutable: true,
    },
    deviceClass: { type: String, enum: deviceClasses },
    credentialVersion,
  },
  { ...schemaOptions, collection: "sessions" },
);

sessionSchema.pre("validate", function () {
  if (this.lastActivityAt < this.createdAt) {
    this.invalidate("lastActivityAt", "Activity precedes creation");
  }
  if (
    this.idleExpiresAt <= this.lastActivityAt ||
    this.idleExpiresAt > this.absoluteExpiresAt
  ) {
    this.invalidate("idleExpiresAt", "Invalid idle deadline");
  }
  if (this.revokedAt && this.revokedAt < this.lastActivityAt) {
    this.invalidate("revokedAt", "Revocation precedes activity");
  }
});

sessionSchema.index({ tokenHash: 1 }, { unique: true });

sessionSchema.index({ userId: 1, revokedAt: 1, idleExpiresAt: 1 });

sessionSchema.index({ absoluteExpiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.plugin(protectReads, ["tokenHash", "credentialVersion"]);

const resetSchema = new Schema(
  {
    userId: userRef,
    tokenHash,
    createdAt,
    expiresAt: { type: Date, required: true, immutable: true },
    consumedAt: Date,
  },
  { ...schemaOptions, collection: "passwordResets" },
);

resetSchema.pre("validate", function () {
  if (this.expiresAt <= this.createdAt) {
    this.invalidate("expiresAt", "Invalid reset deadline");
  }
  if (
    this.consumedAt &&
    (this.consumedAt < this.createdAt || this.consumedAt >= this.expiresAt)
  ) {
    this.invalidate("consumedAt", "Consumption outside reset lifetime");
  }
});

resetSchema.index({ tokenHash: 1 }, { unique: true });

resetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

resetSchema.index({ userId: 1, consumedAt: 1 });
resetSchema.plugin(protectReads, ["tokenHash"]);

function encoded(min: number, max = min) {
  return {
    type: String,
    required: true,
    maxlength: Math.ceil((max * 4) / 3),
    validate(value: string) {
      if (value.length > Math.ceil((max * 4) / 3)) return false;
      const bytes = Buffer.from(value, "base64url");
      return (
        bytes.length >= min &&
        bytes.length <= max &&
        bytes.toString("base64url") === value
      );
    },
  } as const;
}

// Private embedded values must also be safe if serialized on their own.
const privatePart = {
  _id: false,
  strict: "throw",
  toJSON: { transform: () => ({}) },
  toObject: { transform: () => ({}) },
} as const;

const encryptedSecret = new Schema(
  {
    algorithm: { type: String, required: true, enum: ["AES-256-GCM"] },
    ciphertext: encoded(16, 128),
    nonce: encoded(12),
    tag: encoded(16),
    keyVersion: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
  },
  privatePart,
);

const recoveryCode = new Schema(
  {
    codeHash: { type: String, required: true, validate: valid(argon2id) },
    consumedAt: Date,
  },
  privatePart,
);

const mfaSchema = new Schema(
  {
    userId: userRef,
    state: {
      type: String,
      enum: ["pending", "verified"],
      default: "pending",
      required: true,
    },
    encryptedTotp: { type: encryptedSecret, required: true, select: false },
    verifiedAt: Date,
    lastStep: {
      type: Number,
      min: 0,
      validate: Number.isSafeInteger,
      select: false,
    },
    challengeHash: {
      type: String,
      validate: valid(tokenDigest),
      select: false,
    },
    challengeExpiresAt: { type: Date, select: false },
    attempts: {
      type: Number,
      min: 0,
      max: 5,
      validate: Number.isSafeInteger,
      select: false,
    },
    recoveryCodes: {
      type: [recoveryCode],
      select: false,
      default: undefined,
      castNonArrays: false,
      validate: (codes: { codeHash: string }[]) =>
        Array.isArray(codes) &&
        codes.every(Boolean) &&
        codes.length <= 20 &&
        new Set(codes.map((code) => code.codeHash)).size === codes.length,
    },
  },
  {
    ...schemaOptions,
    collection: "mfaCredentials",
    optimisticConcurrency: true,
  },
);

mfaSchema.pre("validate", function () {
  if ((this.state === "verified") !== Boolean(this.verifiedAt)) {
    this.invalidate("verifiedAt", "Verification state and timestamp disagree");
  }
  if (this.recoveryCodes?.length && !this.verifiedAt) {
    this.invalidate("recoveryCodes", "Recovery requires verified enrollment");
  }
  if (
    this.recoveryCodes?.some(
      (code) =>
        code?.consumedAt &&
        this.verifiedAt &&
        code.consumedAt < this.verifiedAt,
    )
  ) {
    this.invalidate("recoveryCodes", "Consumption precedes verification");
  }
});

mfaSchema.index({ userId: 1 }, { unique: true });
mfaSchema.plugin(protectReads, [
  "encryptedTotp",
  "recoveryCodes",
  "lastStep",
  "challengeHash",
  "challengeExpiresAt",
  "attempts",
]);

export const Session = model("Session", sessionSchema);
export const PasswordReset = model("PasswordReset", resetSchema);
export const MfaCredential = model("MfaCredential", mfaSchema);
