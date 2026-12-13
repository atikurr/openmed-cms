import { Schema, model } from "mongoose";
import { z } from "zod";

import {
  createdAt,
  protectReads,
  schemaOptions,
  userRef,
  valid,
} from "./auth.schema.js";
import {
  auditMetadata,
  deviceClasses,
  permissionKey,
  resource,
} from "./auth.validation.js";

const eventOptions = {
  ...schemaOptions,
  timestamps: false,
  versionKey: false,
} as const;

const requestId = {
  type: String,
  required: true,
  validate: valid(z.uuidv4()),
} as const;

const optionalUser = { ...userRef, required: false } as const;

function appendOnly(schema: Schema) {
  function reject() {
    throw new Error("History records are append-only");
  }
  schema.pre("save", function () {
    if (!this.isNew) reject();
  });
  schema.pre(
    [
      "updateOne",
      "updateMany",
      "replaceOne",
      "findOneAndReplace",
      "findOneAndUpdate",
      "findOneAndDelete",
      "deleteOne",
      "deleteMany",
    ],
    reject,
  );
  schema.pre("deleteOne", { document: true, query: false }, reject);
  schema.pre("bulkWrite", reject);
}

const loginSchema = new Schema(
  {
    userId: optionalUser,
    requestId,
    outcome: { type: String, required: true, enum: ["success", "failure"] },
    failureCategory: {
      type: String,
      enum: ["credentials", "account", "mfa", "rate_limit", "other"],
    },
    deviceClass: { type: String, enum: deviceClasses },
    createdAt,
  },
  { ...eventOptions, collection: "loginHistory" },
);

loginSchema.pre("validate", function () {
  if (this.outcome === "success" && !this.userId) {
    this.invalidate("userId", "Missing account");
  }
  if ((this.outcome === "failure") !== Boolean(this.failureCategory)) {
    this.invalidate("failureCategory", "Failure category must match outcome");
  }
});

loginSchema.index({ userId: 1, createdAt: -1 });

loginSchema.index({ requestId: 1 });
loginSchema.plugin(appendOnly);
loginSchema.plugin(protectReads, []);

const metadataSchema = new Schema(
  {
    channel: {
      type: String,
      enum: auditMetadata.shape.channel.unwrap().options,
    },
    reason: { type: String, enum: auditMetadata.shape.reason.unwrap().options },
  },
  { _id: false, strict: "throw" },
);

const auditSchema = new Schema(
  {
    actorId: optionalUser,
    action: { type: String, required: true, validate: valid(permissionKey) },
    resourceType: { type: String, required: true, validate: valid(resource) },
    resourceId: { type: Schema.Types.ObjectId, required: true },
    requestId,
    outcome: {
      type: String,
      enum: ["success", "denied", "failure"],
      required: true,
    },
    metadata: { type: metadataSchema },
    createdAt,
  },
  { ...eventOptions, collection: "auditLogs" },
);

auditSchema.pre("validate", function () {
  if (this.action && this.action.split(".")[0] !== this.resourceType) {
    this.invalidate("action", "Action resource mismatch");
  }
});

auditSchema.index({ actorId: 1, createdAt: -1 });

auditSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });

auditSchema.index({ requestId: 1 });
auditSchema.plugin(appendOnly);
auditSchema.plugin(protectReads, []);

export const LoginHistory = model("LoginHistory", loginSchema);
export const AuditLog = model("AuditLog", auditSchema);
