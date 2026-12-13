import { Schema, model } from "mongoose";

import {
  accountStatuses,
  argon2id,
  displayName,
  email,
  permissionKey,
  roleSlug,
  systemRoles,
} from "./auth.validation.js";
import {
  credentialVersion,
  protectReads,
  references,
  schemaOptions,
  valid,
} from "./auth.schema.js";

const userSchema = new Schema(
  {
    displayName: {
      type: String,
      trim: true,
      required: true,
      validate: valid(displayName),
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      validate: valid(email),
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      validate: valid(argon2id),
    },
    roleIds: references("Role", 32),
    status: {
      type: String,
      required: true,
      enum: accountStatuses,
      default: "disabled",
    },
    emailVerifiedAt: Date,
    passwordChangedAt: Date,
    lastLoginAt: Date,
    credentialVersion: { ...credentialVersion, default: 1 },
  },
  { ...schemaOptions, collection: "users" },
);

userSchema.index({ email: 1 }, { unique: true });

userSchema.index({ roleIds: 1, status: 1 });
userSchema.plugin(protectReads, ["passwordHash", "credentialVersion"]);

const roleSchema = new Schema(
  {
    disabledAt: Date,
    deletedAt: Date,
    name: {
      type: String,
      required: true,
      trim: true,
      validate: valid(displayName),
    },
    slug: {
      type: String,
      required: true,
      immutable: true,
      validate: valid(roleSlug),
    },
    isSystem: {
      type: Boolean,
      default: false,
      required: true,
      immutable: true,
    },
    permissionIds: references("Permission", 512),
  },
  { ...schemaOptions, collection: "roles" },
);

roleSchema.pre("validate", function () {
  if (!this.isNew) return;
  const reserved = Object.hasOwn(systemRoles, this.slug);
  if (
    reserved !== this.isSystem ||
    (reserved &&
      this.name !== systemRoles[this.slug as keyof typeof systemRoles])
  ) {
    this.invalidate("slug", "Invalid system role definition");
  }
});

roleSchema.index({ slug: 1 }, { unique: true });
roleSchema.plugin(protectReads, []);

const permissionSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      immutable: true,
      validate: valid(permissionKey),
    },
    description: { type: String, trim: true, maxlength: 240 },
    isSystem: {
      type: Boolean,
      default: false,
      required: true,
      immutable: true,
    },
  },
  { ...schemaOptions, collection: "permissions" },
);

permissionSchema.index({ key: 1 }, { unique: true });
permissionSchema.plugin(protectReads, []);

export const User = model("User", userSchema);
export const Role = model("Role", roleSchema);
export const Permission = model("Permission", permissionSchema);
