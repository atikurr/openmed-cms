
import { Types } from "mongoose";

import { AppError } from "../../errors/app.error.js";

import {
  allowed,
  type Principal,
} from "../auth/permissions.js";

import {
  contentVersionSchema,
  accessSchema,
  hasCurrentApproval,
} from "../content/access.model.js";

/* =========================================================
   NEWS POLICY TYPES
========================================================= */

export type NewsPolicyRecord = {
  status: string;

  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;

  assignedTo?: Types.ObjectId;

  contentVersion?: number;

  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  approvedVersion?: number;

  embargoUntil?: Date;

  deletedAt?: Date | null;
};

/* =========================================================
   ERROR HANDLING
========================================================= */

export function denyNewsAccess(): never {
  throw new AppError("Access denied.", {
    statusCode: 403,
    code: "INSUFFICIENT_PERMISSIONS",
  });
}

export function newsMissing(): never {
  throw new AppError("News not found.", {
    statusCode: 404,
    code: "NOT_FOUND",
  });
}

export function newsConflict(): never {
  throw new AppError(
    "News changed or unavailable. Reload before continuing.",
    {
      statusCode: 409,
      code: "CONFLICT",
    },
  );
}

/* =========================================================
   ACCOUNT HELPERS
========================================================= */

export function newsActorId(
  actor: Principal,
): Types.ObjectId {
  if (!/^[a-f0-9]{24}$/.test(actor.id)) {
    denyNewsAccess();
  }

  return new Types.ObjectId(actor.id);
}

export function isNewsAdministrator(
  actor: Principal,
): boolean {
  return (
    actor.roles.includes("super-admin") ||
    actor.roles.includes("administrator")
  );
}

export function isActiveNews(
  record: NewsPolicyRecord,
): boolean {
  return (
    !record.deletedAt &&
    [
      "draft",
      "in_review",
      "scheduled",
      "published",
    ].includes(record.status)
  );
}

export function isNewsAssignedTo(
  record: NewsPolicyRecord,
  actor: Principal,
): boolean {
  return (
    isActiveNews(record) &&
    record.assignedTo instanceof Types.ObjectId &&
    record.assignedTo.equals(newsActorId(actor))
  );
}

/* =========================================================
   READ AUTHORIZATION
========================================================= */

export function requireNewsReader(
  actor: Principal | null | undefined,
): Principal {
  if (!actor) {
    throw new AppError(
      "Authentication required.",
      {
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
      },
    );
  }

  if (
    !allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    })
  ) {
    denyNewsAccess();
  }

  return actor;
}

/* =========================================================
   CREATE AUTHORIZATION
========================================================= */

export function requireNewsCreator(
  actor: Principal | null | undefined,
): Principal {
  const reader = requireNewsReader(actor);

  if (
    !allowed(reader, "pages.edit", {
      resource: "pages",
      inScope: true,
    })
  ) {
    denyNewsAccess();
  }

  return reader;
}

/* =========================================================
   DRAFT VISIBILITY
========================================================= */

export function canReadNewsDraft(
  record: NewsPolicyRecord,
  actor: Principal,
): boolean {
  return (
    isNewsAssignedTo(record, actor) &&
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    })
  );
}

/* =========================================================
   DRAFT EDITING
========================================================= */

export function canEditNewsDraft(
  record: NewsPolicyRecord,
  actor: Principal,
): boolean {
  return (
    canReadNewsDraft(record, actor) &&
    record.status !== "scheduled" &&
    contentVersionSchema.safeParse(
      record.contentVersion,
    ).success &&
    allowed(actor, "pages.edit", {
      resource: "pages",
      inScope: true,
    })
  );
}

export function requireNewsEditor(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  if (!canEditNewsDraft(record, actor)) {
    denyNewsAccess();
  }
}

/* =========================================================
   ASSIGNMENT AUTHORIZATION
========================================================= */

export function canReceiveNewsAssignment(
  actor: Principal,
): boolean {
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

export function requireNewsAssignmentAuthority(
  actor: Principal,
): void {
  if (
    !isNewsAdministrator(actor) ||
    actor.recent !== true ||
    !canReceiveNewsAssignment(actor)
  ) {
    denyNewsAccess();
  }
}

/* =========================================================
   ADMINISTRATIVE AUTHORITY
========================================================= */

export function requireNewsAdministrator(
  actor: Principal,
): void {
  requireNewsReader(actor);

  if (
    !isNewsAdministrator(actor) ||
    actor.recent !== true ||
    !actor.permissions.includes("news.publish")
  ) {
    denyNewsAccess();
  }
}

/* =========================================================
   REVIEW AUTHORIZATION
========================================================= */

export function canReviewNews(
  record: NewsPolicyRecord,
  actor: Principal,
): boolean {
  return (
    isActiveNews(record) &&
    isNewsAdministrator(actor) &&
    actor.recent === true &&
    record.assignedTo instanceof Types.ObjectId &&
    contentVersionSchema.safeParse(
      record.contentVersion,
    ).success &&
    allowed(actor, "pages.read", {
      resource: "pages",
      inScope: true,
    }) &&
    actor.permissions.includes("news.publish")
  );
}

export function requireNewsReviewer(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  if (!canReviewNews(record, actor)) {
    denyNewsAccess();
  }
}

/* =========================================================
   INDEPENDENT APPROVAL
========================================================= */

export function canApproveNews(
  record: NewsPolicyRecord,
  actor: Principal,
): boolean {
  if (
    !canReviewNews(record, actor) ||
    record.status === "scheduled"
  ) {
    return false;
  }

  if (
    !(record.createdBy instanceof Types.ObjectId) ||
    !(record.updatedBy instanceof Types.ObjectId)
  ) {
    return false;
  }

  const actorId = newsActorId(actor);

  return (
    !record.createdBy.equals(actorId) &&
    !record.updatedBy.equals(actorId)
  );
}

export function requireNewsApprover(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  if (!canApproveNews(record, actor)) {
    denyNewsAccess();
  }
}

/* =========================================================
   PUBLICATION APPROVAL VALIDATION
========================================================= */

export function hasValidNewsApproval(
  record: NewsPolicyRecord,
  now: Date = new Date(),
): boolean {
  const version =
    contentVersionSchema.safeParse(
      record.contentVersion,
    );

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

  return hasCurrentApproval(
    access.data,
    version.data,
    now,
  );
}

/* =========================================================
   MANUAL PUBLICATION AUTHORIZATION
========================================================= */

export function canPublishNews(
  record: NewsPolicyRecord,
  actor: Principal,
  now: Date = new Date(),
): boolean {
  return (
    canReviewNews(record, actor) &&
    record.status !== "scheduled" &&
    allowed(actor, "news.publish", {
      resource: "news",
      inScope: true,
      approved: hasValidNewsApproval(
        record,
        now,
      ),
    })
  );
}

export function requireNewsPublisher(
  record: NewsPolicyRecord,
  actor: Principal,
  now: Date = new Date(),
): void {
  if (!canPublishNews(record, actor, now)) {
    denyNewsAccess();
  }
}

/* =========================================================
   LEGACY SCHEDULE RECOVERY

   Only authorized administrators may return existing
   scheduled articles to draft.

   New scheduling is not supported.
========================================================= */

export function requireNewsScheduleCancellation(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  requireNewsAdministrator(actor);

  if (
    record.deletedAt ||
    record.status !== "scheduled"
  ) {
    newsConflict();
  }
}

/* =========================================================
   UNPUBLISH AUTHORIZATION
========================================================= */

export function requireNewsWithdrawal(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  requireNewsAdministrator(actor);

  if (
    record.deletedAt ||
    record.status !== "published"
  ) {
    newsConflict();
  }
}

/* =========================================================
   SOFT DELETE AUTHORIZATION
========================================================= */

export function requireNewsDeletion(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  requireNewsAdministrator(actor);

  if (
    record.deletedAt ||
    ![
      "draft",
      "in_review",
      "archived",
    ].includes(record.status)
  ) {
    newsConflict();
  }
}

/* =========================================================
   LEGACY REVISION INITIALIZATION
========================================================= */

export function requireNewsLegacyInitializer(
  record: NewsPolicyRecord,
  actor: Principal,
): void {
  requireNewsAssignmentAuthority(actor);

  if (
    !isActiveNews(record) ||
    record.status === "scheduled" ||
    record.contentVersion !== undefined
  ) {
    newsConflict();
  }
}
