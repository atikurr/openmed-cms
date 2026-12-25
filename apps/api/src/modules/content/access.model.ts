import { z } from "zod";

import { id, ref } from "../shared/persistence.js";

export const MAX_CONTENT_VERSION = 2147483647;

export const contentVersionSchema = z.int().min(1).max(MAX_CONTENT_VERSION);

export const accessFields = {
  assignedTo: id.optional(),
  approvedBy: id.optional(),
  approvedAt: z.date().optional(),
  approvedVersion: contentVersionSchema.optional(),
  embargoUntil: z.date().optional(),
};

export const accessPersistenceFields = {
  assignedTo: ref("User"),
  approvedBy: ref("User"),
  approvedAt: Date,
  approvedVersion: Number,
  embargoUntil: Date,
};

export const accessSchema = z.strictObject(accessFields);

export type ContentAccess = z.infer<typeof accessSchema>;

export function nextContentVersion(currentVersion: number): number {
  const current = contentVersionSchema.parse(currentVersion);

  return contentVersionSchema.parse(current + 1);
}

export function hasValidAccessState(record: ContentAccess): boolean {
  const hasApprover = record.approvedBy !== undefined;
  const hasApprovalDate = record.approvedAt !== undefined;
  const hasApprovalVersion = record.approvedVersion !== undefined;

  return hasApprover === hasApprovalDate && hasApprover === hasApprovalVersion;
}

export function hasCurrentApproval(
  record: ContentAccess,
  currentVersion: number,
  now: Date = new Date(),
): boolean {
  if (
    !hasValidAccessState(record) ||
    !record.approvedBy ||
    !record.approvedAt ||
    record.approvedVersion === undefined ||
    !contentVersionSchema.safeParse(currentVersion).success ||
    !Number.isFinite(now.getTime())
  ) {
    return false;
  }

  const approvalTime = record.approvedAt.getTime();

  if (
    !Number.isFinite(approvalTime) ||
    approvalTime > now.getTime() ||
    record.approvedVersion !== currentVersion
  ) {
    return false;
  }

  if (record.embargoUntil !== undefined) {
    const embargoTime = record.embargoUntil.getTime();

    if (!Number.isFinite(embargoTime) || embargoTime > now.getTime()) {
      return false;
    }
  }

  return true;
}

export function clearedApproval() {
  return {
    approvedBy: undefined,
    approvedAt: undefined,
    approvedVersion: undefined,
  };
}
