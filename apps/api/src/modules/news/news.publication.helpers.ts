
import {
  Types,
  type ClientSession,
} from "mongoose";

import {
  resolveRoles,
} from "../auth/authorization.js";

import {
  MfaCredential,
} from "../auth/credential.model.js";

import {
  developmentAccountFilter,
} from "../auth/development.account.js";

import {
  User,
} from "../auth/identity.model.js";

import type {
  Principal,
} from "../auth/permissions.js";

import {
  eligibleAccount,
  lockAccount,
  productionAccountFilter,
} from "../auth/session.repository.js";

import {
  productionAuthConfig,
} from "../auth/production.config.js";

import {
  Media,
} from "../content/content.model.js";

import {
  canReceiveNewsAssignment,
  denyNewsAccess,
  isNewsAdministrator,
  newsConflict,
  type NewsPolicyRecord,
} from "./news.policy.js";

/* =========================================================
   PUBLICATION CONSTANTS
========================================================= */

const QUERY_TIMEOUT_MS = 2000;

/* =========================================================
   DATE VALIDATION
========================================================= */

function validDate(
  value: unknown,
): value is Date {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

/* =========================================================
   ELIGIBLE ACCOUNT VERIFICATION
========================================================= */

export async function eligiblePrincipal(
  userId: Types.ObjectId,
  session: ClientSession,
): Promise<Principal | null> {
  if (!(userId instanceof Types.ObjectId)) {
    return null;
  }

  const environment =
    process.env.NODE_ENV;

  const isTest =
    environment === "test";

  const isDevelopment =
    environment === "development" &&
    process.env.OPENMED_DEV_AUTH_ENABLED ===
      "true";

  const isProduction =
    environment === "production";

  if (
    !isTest &&
    !isDevelopment &&
    !isProduction
  ) {
    return null;
  }

  if (isProduction) {
    productionAuthConfig().guard();
  }

  const accountFilter =
    isDevelopment
      ? developmentAccountFilter()
      : isProduction
        ? productionAccountFilter()
        : {
            ...eligibleAccount(),

            email: /@example\.test$/,
          };

  const user = await User.findOne({
    ...accountFilter,

    _id: userId,
  })
    .session(session)
    .maxTimeMS(QUERY_TIMEOUT_MS);

  if (!user) {
    return null;
  }

  const enrolled =
    await MfaCredential.exists({
      userId,

      state: "verified",
    })
      .session(session)
      .maxTimeMS(QUERY_TIMEOUT_MS);

  if (!enrolled) {
    return null;
  }

  const rights = await resolveRoles(
    user.roleIds,
    session,
  );

  if (!rights) {
    return null;
  }

  return {
    ...rights,

    id: String(user._id),

    recent: false,
  };
}

/* =========================================================
   ASSIGNMENT TARGET VALIDATION
========================================================= */

export async function requireAssignmentTarget(
  targetId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const target =
    await eligiblePrincipal(
      targetId,
      session,
    );

  if (
    !target ||
    !canReceiveNewsAssignment(target)
  ) {
    newsConflict();
  }

  await lockAccount(
    targetId,
    session,
  );
}

/* =========================================================
   ASSIGNED EDITOR VALIDATION
========================================================= */

export async function requireAssignedEditor(
  record: Pick<
    NewsPolicyRecord,
    "assignedTo"
  >,

  session: ClientSession,
): Promise<void> {
  if (
    !(record.assignedTo instanceof Types.ObjectId)
  ) {
    newsConflict();
  }

  await requireAssignmentTarget(
    record.assignedTo,
    session,
  );
}

/* =========================================================
   APPROVER ELIGIBILITY VALIDATION
========================================================= */

export async function requireEligibleApprover(
  record: Pick<
    NewsPolicyRecord,
    "approvedBy"
  >,

  session: ClientSession,
): Promise<void> {
  if (
    !(record.approvedBy instanceof Types.ObjectId)
  ) {
    denyNewsAccess();
  }

  const approver =
    await eligiblePrincipal(
      record.approvedBy,
      session,
    );

  if (
    !approver ||
    !isNewsAdministrator(approver) ||
    !approver.permissions.includes(
      "pages.read",
    ) ||
    !approver.permissions.includes(
      "news.publish",
    )
  ) {
    denyNewsAccess();
  }

  await lockAccount(
    record.approvedBy,
    session,
  );
}

/* =========================================================
   FEATURED MEDIA VALIDATION
========================================================= */

export async function validateFeaturedMedia(
  featuredMediaId: string | undefined,

  session: ClientSession,
): Promise<void> {
  if (featuredMediaId === undefined) {
    return;
  }

  if (
    typeof featuredMediaId !== "string" ||
    !/^[a-f0-9]{24}$/.test(featuredMediaId)
  ) {
    newsConflict();
  }

  const media = await Media.findOne({
    _id: new Types.ObjectId(
      featuredMediaId,
    ),

    resourceType: "image",

    visibility: "public",

    status: "ready",
  })
    .select("_id")
    .session(session)
    .maxTimeMS(QUERY_TIMEOUT_MS);

  if (!media) {
    newsConflict();
  }
}

/* =========================================================
   PUBLICATION WINDOW VALIDATION
========================================================= */

export function validatePublicationWindow(
  startsAt: Date,

  expiresAt: Date | undefined,
): void {
  if (!validDate(startsAt)) {
    newsConflict();
  }

  if (
    expiresAt !== undefined &&
    (
      !validDate(expiresAt) ||
      expiresAt.getTime() <=
        startsAt.getTime()
    )
  ) {
    newsConflict();
  }
}
