
import mongoose, { Types } from "mongoose";

import { Session } from "./credential.model.js";
import { AuditLog } from "./history.model.js";
import { User } from "./identity.model.js";
import { developmentAccountFilter } from "./development.account.js";
import { productionAuthConfig } from "./production.config.js";

import type { ClientSession } from "mongoose";

export type UserId = Types.ObjectId;

export function eligibleAccount() {
  return {
    status: "active",
    emailVerifiedAt: { $type: "date" },
    passwordChangedAt: { $type: "date" },
    credentialVersion: { $gte: 1 },
  } as const;
}

export function productionAccountFilter() {
  return {
    ...eligibleAccount(),
    email: { $not: /@example\.test$/i },
    "roleIds.0": { $exists: true },
  };
}

// Serialize account-wide mutations on an existing user.
export async function lockAccount(
  userId: UserId,
  session: ClientSession,
) {
  if (!(userId instanceof Types.ObjectId)) {
    throw new Error("Invalid account");
  }

  const result = await User.collection.updateOne(
    { _id: userId },
    { $inc: { __v: 1 } },
    { session },
  );

  if (result.matchedCount !== 1) {
    throw new Error("Account unavailable");
  }
}

export function live(now: Date) {
  return {
    revokedAt: null,
    idleExpiresAt: { $gt: now },
    absoluteExpiresAt: { $gt: now },
    lastActivityAt: { $lte: now },
  };
}

export async function findSession(
  tokenHash: string,
  now: Date,
  transaction: ClientSession,
) {
  const isTest = process.env.NODE_ENV === "test";

  const isDevelopment =
    process.env.NODE_ENV === "development" &&
    process.env.OPENMED_DEV_AUTH_ENABLED === "true";

  const isProduction =
    process.env.NODE_ENV === "production";

  // Authentication remains unavailable in unsupported environments.
  if (!isTest && !isDevelopment && !isProduction) {
    return null;
  }

  if (isProduction) {
    productionAuthConfig().guard();
  }

  const accountFilter = isDevelopment
    ? developmentAccountFilter()
    : isProduction
      ? productionAccountFilter()
      : {
          ...eligibleAccount(),
          email: /@example\.test$/,
        };

  const record = await Session.findOne({
    ...live(now),
    tokenHash,
    assurance: {
      $in: isTest
        ? ["synthetic-mfa", "totp", "recovery"]
        : ["totp", "recovery"],
    },
  })
    .select("+credentialVersion +tokenHash")
    .session(transaction);

  if (
    !record ||
    !Number.isSafeInteger(record.credentialVersion) ||
    record.credentialVersion < 1
  ) {
    return null;
  }

  const owner = await User.exists({
    ...accountFilter,
    _id: record.userId,
    credentialVersion: record.credentialVersion,
    ...(record.assurance === "synthetic-mfa"
      ? { roleIds: { $size: 0 } }
      : { "roleIds.0": { $exists: true } }),
  }).session(transaction);

  return owner ? record : null;
}

export async function revokeRecords(
  userId: UserId,
  now: Date,
  transaction: ClientSession,
  selection: {
    only?: UserId;
    except?: UserId;
  } = {},
) {
  const filter = selection.except
    ? { _id: { $ne: selection.except } }
    : {};

  // Revocation must not depend on session expiry.
  const result = await Session.collection.updateMany(
    {
      userId,
      revokedAt: null,
      ...filter,
      ...(selection.only ? { _id: selection.only } : {}),
    },
    {
      $set: {
        revokedAt: now,
        updatedAt: now,
      },
    },
    { session: transaction },
  );

  return result.modifiedCount;
}

export async function securityEvent(
  userId: UserId,
  action: string,
  requestId: string,
  session: ClientSession,
) {
  await new AuditLog({
    action: "users." + action,
    resourceType: "users",
    resourceId: userId,
    requestId,
    outcome:
      action === "reset_delivery_failed"
        ? "failure"
        : "success",
    metadata: {
      channel: "system",
      reason: "security",
    },
  }).save({ session });
}

export async function atomic<T>(
  operation: (transaction: ClientSession) => Promise<T>,
) {
  try {
    return await mongoose.connection.transaction(operation, {
      readPreference: "primary",
      writeConcern: { w: "majority" },
    });
  } catch {
    throw new Error("Authentication operation unavailable");
  }
}
