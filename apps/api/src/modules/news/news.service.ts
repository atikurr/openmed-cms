
import { isDeepStrictEqual } from "node:util";

import mongoose, {
  Types,
  type ClientSession,
  type PipelineStage,
} from "mongoose";

import { principal } from "../auth/authorization.js";
import { AuditLog } from "../auth/history.model.js";
import type { Principal } from "../auth/permissions.js";
import { lockAccount } from "../auth/session.repository.js";

import {
  clearedApproval,
  contentVersionSchema,
  MAX_CONTENT_VERSION,
  nextContentVersion,
} from "../content/access.model.js";

import { transaction } from "../pages/service.js";

import {
  News,
  newsDraftInput,
  newsPublishedSnapshot,
  type NewsDraft,
  type NewsRecord,
} from "./news.model.js";

import {
  newsActorId,
  newsMissing,
  newsConflict,
  isActiveNews,
  canReadNewsDraft,
  requireNewsReader,
  requireNewsCreator,
  requireNewsEditor,
  requireNewsAssignmentAuthority,
  requireNewsAdministrator,
  requireNewsReviewer,
  requireNewsApprover,
  requireNewsPublisher,
  requireNewsScheduleCancellation,
  requireNewsWithdrawal,
  requireNewsDeletion,
  requireNewsLegacyInitializer,
} from "./news.policy.js";

import {
  requireAssignmentTarget,
  requireAssignedEditor,
  requireEligibleApprover,
  validateFeaturedMedia,
  validatePublicationWindow,
} from "./news.publication.helpers.js";

import {
  newsStatus,
  type NewsFilters,
  type CreateNewsInput,
  type UpdateNewsInput,
  type AssignNewsInput,
  type InitializeNewsInput,
  type ApproveNewsInput,
  type NewsEmbargoInput,
  type PublishNewsInput,
  type CancelNewsScheduleInput,
  type UnpublishNewsInput,
  type DeleteNewsInput,
} from "./news.validation.js";

/* =========================================================
   DATABASE DOCUMENT TYPES
========================================================= */

type StoredNews = NewsRecord & {
  createdAt: Date;
  updatedAt: Date;
  __v: number;
};

function collection() {
  return mongoose.model<StoredNews>(News.modelName);
}

type NewsDocument = InstanceType<
  ReturnType<typeof collection>
>;

type NewsProjection = {
  _id: Types.ObjectId;
  slug: string;
  content: unknown;
  status: string;
  draftVisible: boolean;
  updatedAt: Date;
  version: number | null;
  publishedAt?: Date;
  scheduledAt?: Date;
  expiresAt?: Date;
};

export type NewsWorkflowCommand =
  | {
      action: "assign";
      id: string;
      input: AssignNewsInput;
    }
  | {
      action: "initialize_revision";
      id: string;
      input: InitializeNewsInput;
    }
  | {
      action: "approve";
      id: string;
      input: ApproveNewsInput;
    }
  | {
      action: "set_embargo";
      id: string;
      input: NewsEmbargoInput;
    }
  | {
      action: "publish";
      id: string;
      input: PublishNewsInput;
    }
  | {
      action: "cancel_schedule";
      id: string;
      input: CancelNewsScheduleInput;
    }
  | {
      action: "unpublish";
      id: string;
      input: UnpublishNewsInput;
    }
  | {
      action: "delete";
      id: string;
      input: DeleteNewsInput;
    };

const activeStatuses: NewsRecord["status"][] = [
  "draft",
  "in_review",
  "scheduled",
  "published",
];

/* =========================================================
   SHARED UTILITIES
========================================================= */

function escapeSearch(value: string): string {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
}

function validDate(value: unknown): value is Date {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

function optionalDate(
  value: string | null | undefined,
): Date | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const date = new Date(value);

  if (!validDate(date)) {
    newsConflict();
  }

  return date;
}

function requireExpectedVersion(
  record: NewsDocument,
  expectedVersion: number,
): void {
  if (
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0 ||
    record.__v !== expectedVersion
  ) {
    newsConflict();
  }
}

function requireContentVersion(
  record: NewsDocument,
): number {
  const parsed = contentVersionSchema.safeParse(
    record.contentVersion,
  );

  if (!parsed.success) {
    newsConflict();
  }

  return parsed.data;
}

function invalidateApproval(
  record: NewsDocument,
): void {
  record.set(clearedApproval());

  if (record.status === "in_review") {
    record.set("status", "draft");
  }
}

function advanceContentVersion(
  record: NewsDocument,
): void {
  const current = requireContentVersion(record);

  if (current >= MAX_CONTENT_VERSION) {
    newsConflict();
  }

  record.set(
    "contentVersion",
    nextContentVersion(current),
  );

  invalidateApproval(record);
}

/* =========================================================
   DRAFT CONTENT
========================================================= */

function draftContent(
  record: NewsDocument,
): NewsDraft {
  const featuredMediaId = record.featuredMediaId;

  if (
    featuredMediaId !== undefined &&
    !(featuredMediaId instanceof Types.ObjectId)
  ) {
    newsConflict();
  }

  const parsed = newsDraftInput.safeParse({
    title: record.title,
    slug: record.slug,
    summary: record.summary,
    body: record.body,

    ...(featuredMediaId
      ? {
          featuredMediaId:
            featuredMediaId.toHexString(),
        }
      : {}),
  });

  if (!parsed.success) {
    newsConflict();
  }

  return parsed.data;
}

function setDraft(
  record: NewsDocument,
  draft: NewsDraft,
): void {
  const {
    featuredMediaId,
    ...article
  } = draft;

  record.set({
    ...article,

    featuredMediaId: featuredMediaId
      ? new Types.ObjectId(featuredMediaId)
      : undefined,
  });
}

/* =========================================================
   PUBLICATION VISIBILITY
========================================================= */

function publicationFilter(now: Date) {
  return {
    status: "published" as const,

    publishedAt: {
      $type: "date" as const,
      $lte: now,
    },

    publishedSnapshot: {
      $type: "object" as const,
    },

    $or: [
      {
        expiresAt: {
          $exists: false,
        },
      },
      {
        expiresAt: {
          $type: "date" as const,
          $gt: now,
        },
      },
    ],
  };
}

function visibilityFilter(
  actor: Principal,
  now: Date,
) {
  return {
    deletedAt: null,

    $or: [
      {
        assignedTo: newsActorId(actor),

        status: {
          $in: activeStatuses,
        },
      },

      publicationFilter(now),
    ],
  };
}

function publishedContent(
  record: NewsDocument,
  now: Date,
): NewsDraft {
  if (
    record.deletedAt ||
    record.status !== "published" ||
    !validDate(record.publishedAt) ||
    record.publishedAt.getTime() >
      now.getTime()
  ) {
    newsMissing();
  }

  if (
    record.expiresAt !== undefined &&
    (
      !validDate(record.expiresAt) ||
      record.expiresAt.getTime() <=
        now.getTime()
    )
  ) {
    newsMissing();
  }

  const parsed =
    newsPublishedSnapshot.safeParse(
      record.publishedSnapshot,
    );

  if (
    !parsed.success ||
    parsed.data.slug !== record.slug
  ) {
    newsMissing();
  }

  return parsed.data;
}

/* =========================================================
   AUTHORIZED DATA TRANSFER OBJECTS
========================================================= */

function newsDto(
  record: NewsDocument,
  actor: Principal,
  now: Date,
) {
  requireNewsReader(actor);

  const draftVisible =
    canReadNewsDraft(record, actor);

  const content = draftVisible
    ? draftContent(record)
    : publishedContent(record, now);

  return {
    id: String(record._id),

    ...content,

    status: record.status,

    updatedAt: draftVisible
      ? record.updatedAt
      : record.publishedAt,

    version: draftVisible
      ? record.__v
      : null,

    publishedAt:
      record.publishedAt ?? null,

    scheduledAt: draftVisible
      ? record.scheduledAt ?? null
      : null,

    expiresAt:
      record.expiresAt ?? null,
  };
}

function workflowDto(
  record: NewsDocument,
) {
  return {
    id: String(record._id),

    status: record.status,

    assignedTo: record.assignedTo
      ? String(record.assignedTo)
      : null,

    contentVersion:
      record.contentVersion ?? null,

    approvedBy: record.approvedBy
      ? String(record.approvedBy)
      : null,

    approvedAt:
      record.approvedAt ?? null,

    approvedVersion:
      record.approvedVersion ?? null,

    embargoUntil:
      record.embargoUntil ?? null,

    scheduledAt:
      record.scheduledAt ?? null,

    publishedAt:
      record.publishedAt ?? null,

    expiresAt:
      record.expiresAt ?? null,

    deletedAt:
      record.deletedAt ?? null,

    version: record.__v,

    updatedAt: record.updatedAt,
  };
}

function reviewDto(
  record: NewsDocument,
  actor: Principal,
) {
  requireNewsReviewer(record, actor);

  return {
    ...workflowDto(record),

    ...draftContent(record),

    createdBy: String(record.createdBy),

    updatedBy: String(record.updatedBy),
  };
}

/* =========================================================
   AUTHORIZED LIST PROJECTION
========================================================= */

function authorizedProjection(
  actor: Principal,
): PipelineStage.Project {
  const assigned = {
    $eq: [
      "$assignedTo",
      newsActorId(actor),
    ],
  };

  return {
    $project: {
      _id: 1,
      slug: 1,
      status: 1,

      draftVisible: assigned,

      content: {
        $cond: [
          assigned,

          {
            title: "$title",
            slug: "$slug",
            summary: "$summary",
            body: "$body",

            featuredMediaId: {
              $toString: "$featuredMediaId",
            },
          },

          "$publishedSnapshot",
        ],
      },

      createdAt: {
        $cond: [
          assigned,
          "$createdAt",
          "$publishedAt",
        ],
      },

      updatedAt: {
        $cond: [
          assigned,
          "$updatedAt",
          "$publishedAt",
        ],
      },

      version: {
        $cond: [
          assigned,
          "$__v",
          null,
        ],
      },

      publishedAt: 1,

      scheduledAt: {
        $cond: [
          assigned,
          "$scheduledAt",
          null,
        ],
      },

      expiresAt: 1,
    },
  };
}

function projectedDto(
  row: NewsProjection,
) {
  let candidate = row.content;

  if (
    row.draftVisible &&
    candidate !== null &&
    typeof candidate === "object" &&
    !Array.isArray(candidate)
  ) {
    const {
      featuredMediaId,
      ...article
    } = candidate as Record<string, unknown>;

    candidate = {
      ...article,

      ...(featuredMediaId !== null &&
      featuredMediaId !== undefined
        ? { featuredMediaId }
        : {}),
    };
  }

  const parsed =
    newsDraftInput.safeParse(candidate);

  const status =
    newsStatus.safeParse(row.status);

  if (
    !parsed.success ||
    !status.success ||
    !validDate(row.updatedAt) ||
    row.slug !== parsed.data.slug
  ) {
    newsMissing();
  }

  return {
    id: String(row._id),

    ...parsed.data,

    status: status.data,

    updatedAt: row.updatedAt,

    version: row.draftVisible
      ? row.version
      : null,

    publishedAt:
      row.publishedAt ?? null,

    scheduledAt: row.draftVisible
      ? row.scheduledAt ?? null
      : null,

    expiresAt:
      row.expiresAt ?? null,
  };
}

/* =========================================================
   DATABASE READ HELPERS
========================================================= */

async function findNews(
  id: string,
  actor: Principal,
  session: ClientSession,
  now: Date,
): Promise<NewsDocument> {
  const record = await collection()
    .findOne({
      ...visibilityFilter(actor, now),

      _id: new Types.ObjectId(id),
    })
    .session(session)
    .maxTimeMS(2000);

  if (!record) {
    newsMissing();
  }

  return record;
}

async function findWorkflowRecord(
  id: string,
  session: ClientSession,
): Promise<NewsDocument> {
  const record = await collection()
    .findOne({
      _id: new Types.ObjectId(id),

      deletedAt: null,
    })
    .session(session)
    .maxTimeMS(2000);

  if (!record) {
    newsMissing();
  }

  return record;
}

/* =========================================================
   PUBLICATION STATE RESET
========================================================= */

function resetPublication(
  record: NewsDocument,
): void {
  record.set({
    status: "draft",

    scheduledAt: undefined,

    publishedAt: undefined,

    expiresAt: undefined,

    publishedSnapshot: undefined,

    ...clearedApproval(),
  });
}

/* =========================================================
   AUDIT LOGGING
========================================================= */

async function auditNews(
  action: string,
  record: NewsDocument,
  actorId: Types.ObjectId,
  requestId: string,
  session: ClientSession,
): Promise<void> {
  await new AuditLog({
    action: `news.${action}`,

    resourceType: "news",

    resourceId: record._id,

    actorId,

    requestId,

    outcome: "success",

    metadata: {
      channel: "admin",
    },
  }).save({
    session,
  });
}

/* =========================================================
   LIST NEWS
========================================================= */

export async function listNews(
  query: NewsFilters,
  token: string,
) {
  return transaction(async (session) => {
    const actor = requireNewsReader(
      await principal(token, session),
    );

    const now = new Date();

    const {
      search,
      page,
      limit,
      status,
      sort,
      order,
    } = query;

    const pipeline: PipelineStage[] = [
      {
        $match: {
          ...visibilityFilter(actor, now),

          ...(status
            ? { status }
            : {}),
        },
      },

      authorizedProjection(actor),
    ];

    if (search) {
      pipeline.push({
        $match: {
          "content.title": {
            $regex: escapeSearch(search),

            $options: "i",
          },
        },
      });
    }

    const sortField =
      sort === "title"
        ? "content.title"
        : sort;

    pipeline.push({
      $facet: {
        total: [
          {
            $count: "count",
          },
        ],

        rows: [
          {
            $sort: {
              [sortField]:
                order === "asc" ? 1 : -1,

              _id: 1,
            },
          },

          {
            $skip: (page - 1) * limit,
          },

          {
            $limit: limit,
          },
        ],
      },
    });

    const [result] =
      await collection()
        .aggregate<{
          total: {
            count: number;
          }[];

          rows: NewsProjection[];
        }>(pipeline)
        .session(session)
        .option({
          maxTimeMS: 2000,
          allowDiskUse: false,
        });

    return {
      total:
        result?.total[0]?.count ?? 0,

      rows:
        result?.rows.map(projectedDto) ??
        [],
    };
  });
}

/* =========================================================
   GET NEWS DETAILS
========================================================= */

export async function getNews(
  id: string,
  token: string,
) {
  return transaction(async (session) => {
    const actor = requireNewsReader(
      await principal(token, session),
    );

    const now = new Date();

    const record = await findNews(
      id,
      actor,
      session,
      now,
    );

    return newsDto(record, actor, now);
  });
}

/* =========================================================
   ADMINISTRATIVE REVIEW
========================================================= */

export async function getNewsReview(
  id: string,
  token: string,
) {
  return transaction(async (session) => {
    const actor = requireNewsReader(
      await principal(token, session),
    );

    requireNewsAdministrator(actor);

    const record =
      await findWorkflowRecord(
        id,
        session,
      );

    return reviewDto(record, actor);
  });
}

/* =========================================================
   CREATE NEWS
========================================================= */

export async function createNews(
  input: CreateNewsInput,
  token: string,
  requestId: string,
) {
  return transaction(async (session) => {
    const actor = requireNewsCreator(
      await principal(token, session),
    );

    const actorId = newsActorId(actor);

    await lockAccount(actorId, session);

    const draft =
      newsDraftInput.parse(input);

    await validateFeaturedMedia(
      draft.featuredMediaId,
      session,
    );

    const Model = collection();

    const record = new Model({
      createdBy: actorId,

      updatedBy: actorId,

      assignedTo: actorId,

      contentVersion: 1,

      status: "draft",
    });

    setDraft(record, draft);

    await record.save({
      session,
    });

    await auditNews(
      "create",
      record,
      actorId,
      requestId,
      session,
    );

    return newsDto(
      record,
      actor,
      new Date(),
    );
  });
}

/* =========================================================
   UPDATE NEWS
========================================================= */

export async function updateNews(
  id: string,
  input: UpdateNewsInput,
  token: string,
  requestId: string,
) {
  return transaction(async (session) => {
    const actor = requireNewsReader(
      await principal(token, session),
    );

    const actorId = newsActorId(actor);

    await lockAccount(actorId, session);

    const record = await findNews(
      id,
      actor,
      session,
      new Date(),
    );

    requireNewsEditor(record, actor);

    requireExpectedVersion(
      record,
      input.expectedVersion,
    );

    requireContentVersion(record);

    const current =
      draftContent(record);

    const nextMediaId =
      input.featuredMediaId === null
        ? undefined
        : input.featuredMediaId ??
          current.featuredMediaId;

    const next = newsDraftInput.parse({
      title: input.title,

      slug: input.slug,

      summary: input.summary,

      body: input.body,

      ...(nextMediaId
        ? {
            featuredMediaId: nextMediaId,
          }
        : {}),
    });

    // Preserve the currently published URL.
    if (
      record.status === "published" &&
      next.slug !== record.slug
    ) {
      newsConflict();
    }

    if (
      isDeepStrictEqual(
        current,
        next,
      )
    ) {
      return newsDto(
        record,
        actor,
        new Date(),
      );
    }

    await validateFeaturedMedia(
      next.featuredMediaId,
      session,
    );

    advanceContentVersion(record);

    setDraft(record, next);

    record.set("updatedBy", actorId);

    record.increment();

    await record.save({
      session,
    });

    await auditNews(
      "edit",
      record,
      actorId,
      requestId,
      session,
    );

    return newsDto(
      record,
      actor,
      new Date(),
    );
  });
}

/* =========================================================
   NEWS WORKFLOW EXECUTION
========================================================= */

export async function executeNewsWorkflow(
  command: NewsWorkflowCommand,
  token: string,
  requestId: string,
) {
  return transaction(async (session) => {
    const actor = requireNewsReader(
      await principal(token, session),
    );

    if (
      command.action === "assign" ||
      command.action === "initialize_revision"
    ) {
      requireNewsAssignmentAuthority(actor);
    } else {
      requireNewsAdministrator(actor);
    }

    const actorId = newsActorId(actor);

    await lockAccount(actorId, session);

    const record =
      await findWorkflowRecord(
        command.id,
        session,
      );

    requireExpectedVersion(
      record,
      command.input.expectedVersion,
    );

    const now = new Date();

    switch (command.action) {
      /* -------------------------------------------------
         ASSIGN EDITOR
      ------------------------------------------------- */

      case "assign": {
        requireNewsAssignmentAuthority(actor);

        if (
          !isActiveNews(record) ||
          record.status === "scheduled"
        ) {
          newsConflict();
        }

        const targetId =
          new Types.ObjectId(
            command.input.assignedTo,
          );

        await requireAssignmentTarget(
          targetId,
          session,
        );

        if (
          record.assignedTo?.equals(
            targetId,
          )
        ) {
          return workflowDto(record);
        }

        record.set(
          "assignedTo",
          targetId,
        );

        invalidateApproval(record);

        break;
      }

      /* -------------------------------------------------
         INITIALIZE LEGACY REVISION
      ------------------------------------------------- */

      case "initialize_revision": {
        requireNewsLegacyInitializer(
          record,
          actor,
        );

        draftContent(record);

        record.set(
          "contentVersion",
          1,
        );

        invalidateApproval(record);

        break;
      }

      /* -------------------------------------------------
         INDEPENDENT APPROVAL
      ------------------------------------------------- */

      case "approve": {
        requireNewsApprover(
          record,
          actor,
        );

        const currentVersion =
          requireContentVersion(record);

        if (
          currentVersion !==
          command.input.expectedContentVersion
        ) {
          newsConflict();
        }

        await requireAssignedEditor(
          record,
          session,
        );

        const draft =
          draftContent(record);

        await validateFeaturedMedia(
          draft.featuredMediaId,
          session,
        );

        record.set({
          approvedBy: actorId,

          approvedAt: now,

          approvedVersion:
            currentVersion,
        });

        if (
          record.status === "draft"
        ) {
          record.set(
            "status",
            "in_review",
          );
        }

        break;
      }

      /* -------------------------------------------------
         SET OR REMOVE EMBARGO
      ------------------------------------------------- */

      case "set_embargo": {
        requireNewsReviewer(
          record,
          actor,
        );

        if (
          record.status === "scheduled"
        ) {
          newsConflict();
        }

        const embargoUntil =
          optionalDate(
            command.input.embargoUntil,
          );

        if (
          record.embargoUntil?.getTime() ===
          embargoUntil?.getTime()
        ) {
          return workflowDto(record);
        }

        record.set(
          "embargoUntil",
          embargoUntil,
        );

        invalidateApproval(record);

        break;
      }

      /* -------------------------------------------------
         MANUAL NEWS PUBLICATION
      ------------------------------------------------- */

      case "publish": {
        requireNewsPublisher(
          record,
          actor,
          now,
        );

        await requireEligibleApprover(
          record,
          session,
        );

        await requireAssignedEditor(
          record,
          session,
        );

        const draft =
          draftContent(record);

        await validateFeaturedMedia(
          draft.featuredMediaId,
          session,
        );

        const publishedAt =
          new Date();

        const expiresAt =
          command.input.expiresAt === undefined
            ? record.expiresAt
            : optionalDate(
                command.input.expiresAt,
              );

        validatePublicationWindow(
          publishedAt,
          expiresAt,
        );

        requireNewsPublisher(
          record,
          actor,
          publishedAt,
        );

        const snapshot =
          newsPublishedSnapshot.parse(
            draft,
          );

        record.set({
          status: "published",

          publishedAt,

          publishedSnapshot: snapshot,

          scheduledAt: undefined,

          expiresAt,
        });

        break;
      }

      /* -------------------------------------------------
         LEGACY SCHEDULE RECOVERY

         Existing scheduled articles can be returned
         to draft. New scheduling is not supported.
      ------------------------------------------------- */

      case "cancel_schedule": {
        requireNewsScheduleCancellation(
          record,
          actor,
        );

        resetPublication(record);

        break;
      }

      /* -------------------------------------------------
         UNPUBLISH NEWS
      ------------------------------------------------- */

      case "unpublish": {
        requireNewsWithdrawal(
          record,
          actor,
        );

        resetPublication(record);

        break;
      }

      /* -------------------------------------------------
         SOFT DELETE NEWS
      ------------------------------------------------- */

      case "delete": {
        requireNewsDeletion(
          record,
          actor,
        );

        record.set({
          status: "archived",

          deletedAt: now,

          deletedBy: actorId,

          scheduledAt: undefined,

          ...clearedApproval(),
        });

        break;
      }

      default: {
        newsConflict();
      }
    }

    record.increment();

    await record.save({
      session,
    });

    await auditNews(
      command.action,
      record,
      actorId,
      requestId,
      session,
    );

    return workflowDto(record);
  });
}
