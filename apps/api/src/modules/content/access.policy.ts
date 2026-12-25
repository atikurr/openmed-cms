import { Types } from "mongoose";

import { AppError } from "../../errors/app.error.js";
import { allowed, type Principal } from "../auth/permissions.js";

import {
  accessSchema,
  contentVersionSchema,
  hasCurrentApproval,
} from "./access.model.js";

type ContentRecord = {
  assignedTo?: Types.ObjectId;
  contentVersion?: number;
  status: string;
  deletedAt?: Date | null;
};

type ReviewRecord = ContentRecord & {
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  approvedVersion?: number;
  embargoUntil?: Date;
};

type ContentDomain = "catalog" | "pages";

function deny(): never {
  throw new AppError("Access denied.", {
    statusCode: 403,
    code: "INSUFFICIENT_PERMISSIONS",
  });
}

function isActiveContent(record: ContentRecord): boolean {
  return (
    !record.deletedAt &&
    ["draft", "in_review", "scheduled", "published"].includes(record.status)
  );
}

function isContentAdministrator(actor: Principal): boolean {
  return (
    actor.roles.includes("super-admin") || actor.roles.includes("administrator")
  );
}

export function requireContentReader(
  actor: Principal | null | undefined,
): Principal {
  if (!actor) {
    throw new AppError("Authentication required.", {
      statusCode: 401,
      code: "AUTHENTICATION_REQUIRED",
    });
  }

  if (
    !allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    })
  ) {
    deny();
  }

  return actor;
}

export function contentActorId(actor: Principal): Types.ObjectId {
  if (!/^[a-f0-9]{24}$/.test(actor.id)) {
    deny();
  }

  return new Types.ObjectId(actor.id);
}

export function isAssignedTo(record: ContentRecord, actor: Principal): boolean {
  return (
    !record.deletedAt &&
    record.assignedTo instanceof Types.ObjectId &&
    record.assignedTo.equals(contentActorId(actor))
  );
}

export function canReadDraft(record: ContentRecord, actor: Principal): boolean {
  return (
    isActiveContent(record) &&
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: isAssignedTo(record, actor),
    })
  );
}

export function canEditDraft(record: ContentRecord, actor: Principal): boolean {
  return (
    canReadDraft(record, actor) &&
    contentVersionSchema.safeParse(record.contentVersion).success &&
    allowed(actor, "pages.edit", {
      resource: "pages",
      inScope: isAssignedTo(record, actor),
    })
  );
}

export function contentReadFilter(actor: Principal, domain: ContentDomain) {
  requireContentReader(actor);

  const assignedTo = contentActorId(actor);

  const statuses =
    domain === "catalog"
      ? ["draft", "published"]
      : ["draft", "in_review", "scheduled", "published"];

  const publishedReference =
    domain === "catalog"
      ? {
          publishedSnapshot: {
            $type: "object" as const,
          },
        }
      : {
          publishedRevisionId: {
            $type: "objectId" as const,
          },
        };

  return {
    deletedAt: null,
    status: { $in: statuses },
    $or: [
      {
        assignedTo,
      },
      {
        status: "published",
        publishedAt: {
          $type: "date" as const,
        },
        ...publishedReference,
      },
    ],
  };
}

export function requireDraftEditor(
  record: ContentRecord,
  actor: Principal,
): void {
  if (!canEditDraft(record, actor)) {
    deny();
  }
}

export function canManageAssignments(actor: Principal): boolean {
  return (
    isContentAdministrator(actor) &&
    actor.recent === true &&
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    }) &&
    allowed(actor, "pages.edit", {
      resource: "pages",
      inScope: true,
    })
  );
}

export function requireAssignmentAuthority(actor: Principal): void {
  if (!canManageAssignments(actor)) {
    deny();
  }
}

export function canReceiveAssignment(actor: Principal): boolean {
  return (
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    }) &&
    allowed(actor, "pages.edit", {
      resource: "pages",
      inScope: true,
    })
  );
}

export function canReviewDraft(
  record: ContentRecord,
  actor: Principal,
): boolean {
  return (
    isActiveContent(record) &&
    isContentAdministrator(actor) &&
    actor.recent === true &&
    record.assignedTo instanceof Types.ObjectId &&
    contentVersionSchema.safeParse(record.contentVersion).success &&
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    }) &&
    actor.permissions.includes("pages.publish")
  );
}

export function requireDraftReviewer(
  record: ContentRecord,
  actor: Principal,
): void {
  if (!canReviewDraft(record, actor)) {
    deny();
  }
}

export function canApproveRevision(
  record: ReviewRecord,
  actor: Principal,
): boolean {
  if (!canReviewDraft(record, actor)) {
    return false;
  }

  if (
    !(record.createdBy instanceof Types.ObjectId) ||
    !(record.updatedBy instanceof Types.ObjectId)
  ) {
    return false;
  }

  const actorId = contentActorId(actor);

  return !record.createdBy.equals(actorId) && !record.updatedBy.equals(actorId);
}

export function requireRevisionApprover(
  record: ReviewRecord,
  actor: Principal,
): void {
  if (!canApproveRevision(record, actor)) {
    deny();
  }
}

export function canInitializeLegacyRevision(
  record: ContentRecord,
  actor: Principal,
): boolean {
  return (
    canManageAssignments(actor) &&
    isActiveContent(record) &&
    record.contentVersion === undefined
  );
}

export function requireLegacyInitializer(
  record: ContentRecord,
  actor: Principal,
): void {
  if (!canInitializeLegacyRevision(record, actor)) {
    deny();
  }
}

export function canPublishRevision(
  record: ReviewRecord,
  actor: Principal,
  now: Date = new Date(),
): boolean {
  if (!canReviewDraft(record, actor)) {
    return false;
  }

  const version = contentVersionSchema.safeParse(record.contentVersion);

  const access = accessSchema.safeParse({
    assignedTo: record.assignedTo,
    approvedBy: record.approvedBy,
    approvedAt: record.approvedAt,
    approvedVersion: record.approvedVersion,
    embargoUntil: record.embargoUntil,
  });

  if (!version.success || !access.success) {
    return false;
  }

  if (
    !(record.createdBy instanceof Types.ObjectId) ||
    !(record.updatedBy instanceof Types.ObjectId)
  ) {
    return false;
  }

  const approver = access.data.approvedBy;

  if (
    !approver ||
    approver.equals(record.createdBy) ||
    approver.equals(record.updatedBy)
  ) {
    return false;
  }

  const approved = hasCurrentApproval(access.data, version.data, now);

  return allowed(actor, "pages.publish", {
    resource: "pages",
    inScope: isActiveContent(record),
    approved,
  });
}

export function requireRevisionPublisher(
  record: ReviewRecord,
  actor: Principal,
  now: Date = new Date(),
): void {
  if (!canPublishRevision(record, actor, now)) {
    deny();
  }
}

export function canWithdrawPublication(
  record: ContentRecord,
  actor: Principal,
): boolean {
  return (
    !record.deletedAt &&
    record.status === "published" &&
    isContentAdministrator(actor) &&
    actor.recent === true &&
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    }) &&
    actor.permissions.includes("pages.publish")
  );
}

export function requirePublicationWithdrawal(
  record: ContentRecord,
  actor: Principal,
): void {
  if (!canWithdrawPublication(record, actor)) {
    deny();
  }
}
