import { isDeepStrictEqual } from "node:util";

import { Router, type RequestHandler } from "express";

import mongoose, {
  Types,
  type ClientSession,
  type PipelineStage,
} from "mongoose";

import { z } from "zod";

import { AppError } from "../../errors/app.error.js";

import {
  sendSuccess,
  sendCreated,
  sendPaginated,
} from "../../utils/api-response.js";

import { createPaginationMeta } from "../../utils/pagination.js";

import { principal, resolveRoles } from "../auth/authorization.js";
import { MfaCredential } from "../auth/credential.model.js";
import { developmentAccountFilter } from "../auth/development.account.js";
import { AuditLog } from "../auth/history.model.js";
import { User } from "../auth/identity.model.js";

import type { Principal } from "../auth/permissions.js";
import type { SessionCookie } from "../auth/session.cookie.js";

import {
  eligibleAccount,
  lockAccount,
  productionAccountFilter,
} from "../auth/session.repository.js";

import { productionAuthConfig } from "../auth/production.config.js";

import { authorize, conflict, missing } from "../pages/policy.js";

import { transaction } from "../pages/service.js";
import { filters } from "../pages/validation.js";

import { idText, isPlainData, position } from "../shared/persistence.js";

import {
  clearedApproval,
  contentVersionSchema,
  MAX_CONTENT_VERSION,
  nextContentVersion,
} from "./access.model.js";

import {
  canReadDraft,
  canReceiveAssignment,
  contentActorId,
  contentReadFilter,
  requireContentReader,
  requireDraftEditor,
  requireAssignmentAuthority,
  requireLegacyInitializer,
  requireDraftReviewer,
  requireRevisionApprover,
  requireRevisionPublisher,
  requirePublicationWithdrawal,
} from "./access.policy.js";

import {
  Service,
  Technology,
  Program,
  Package,
  Post,
  CaseStudy,
  TrainingProgram,
  details,
  resourceInput,
} from "./content.model.js";

const registry = {
  services: Service,
  technologies: Technology,
  "market-access": Program,
  packages: Package,
  posts: Post,
  "case-studies": CaseStudy,
  "training-programs": TrainingProgram,
};

const kinds = z.enum([
  "services",
  "technologies",
  "market-access",
  "packages",
  "posts",
  "case-studies",
  "training-programs",
]);

type Kind = z.infer<typeof kinds>;

const schemas = {
  services: details.Service,
  technologies: details.Technology,
  "market-access": details.Program,
  packages: details.Package,
  posts: details.Post,
  "case-studies": details.CaseStudy,
  "training-programs": details.TrainingProgram,
};

const auditResources: Record<Kind, string> = {
  services: "services",
  technologies: "technologies",
  "market-access": "programs",
  packages: "packages",
  posts: "posts",
  "case-studies": "case_studies",
  "training-programs": "training_programs",
};

const query = filters.omit({ template: true }).extend({
  status: z.enum(["draft", "published"]).optional(),
});

const version = z.strictObject({
  expectedVersion: z.int().nonnegative(),
});

const assignmentInput = version.extend({
  assignedTo: idText,
});

const approvalInput = version.extend({
  expectedContentVersion: contentVersionSchema,
});

const embargoInput = version.extend({
  embargoUntil: z.iso.datetime().nullable(),
});

const activeStatuses = ["draft", "published"];

type WorkflowAction =
  | "assign"
  | "initialize_revision"
  | "approve"
  | "set_embargo"
  | "publish"
  | "unpublish";

function contract(kind: Kind) {
  return resourceInput.extend({
    sortOrder: position,
    details: schemas[kind],
  });
}

type Draft = z.infer<ReturnType<typeof contract>>;

type CatalogProjection = {
  _id: Types.ObjectId;
  content: unknown;
  status: string;
  updatedAt: Date;
  version: number | null;
};

function deny(): never {
  throw new AppError("Access denied.", {
    statusCode: 403,
    code: "INSUFFICIENT_PERMISSIONS",
  });
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);

  if (!isPlainData(input) || !parsed.success) {
    throw new AppError("Invalid content.", {
      statusCode: 422,
      code: "VALIDATION_ERROR",
    });
  }

  return parsed.data;
}

function collection(kind: Kind) {
  return mongoose.model<
    Draft & {
      status: string;
      createdBy: Types.ObjectId;
      updatedBy: Types.ObjectId;
      assignedTo?: Types.ObjectId;
      approvedBy?: Types.ObjectId;
      approvedAt?: Date;
      approvedVersion?: number;
      embargoUntil?: Date;
      contentVersion?: number;
      publishedAt?: Date;
      publishedSnapshot?: Draft;
      createdAt: Date;
      updatedAt: Date;
      deletedAt?: Date | null;
    }
  >(registry[kind].modelName);
}

type RecordDocument = InstanceType<ReturnType<typeof collection>>;

function draftContent(kind: Kind, record: RecordDocument): Draft {
  return contract(kind).parse({
    title: record.title,
    slug: record.slug,
    summary: record.summary,
    body: record.body,
    details: record.details,
    sortOrder: record.sortOrder,
    relatedServiceIds: record.relatedServiceIds,
  });
}

function publishedContent(kind: Kind, record: RecordDocument): Draft {
  if (
    record.status !== "published" ||
    record.deletedAt ||
    !(record.publishedAt instanceof Date) ||
    !Number.isFinite(record.publishedAt.getTime())
  ) {
    missing();
  }

  const parsed = contract(kind).safeParse(record.publishedSnapshot);

  if (!parsed.success) {
    missing();
  }

  return parsed.data;
}

function requireContentVersion(record: RecordDocument): number {
  const parsed = contentVersionSchema.safeParse(record.contentVersion);

  if (!parsed.success) {
    throw new AppError("Content revision requires initialization.", {
      statusCode: 409,
      code: "CONFLICT",
    });
  }

  return parsed.data;
}

function advanceContentVersion(record: RecordDocument): void {
  const currentVersion = requireContentVersion(record);

  if (currentVersion >= MAX_CONTENT_VERSION) {
    throw new AppError("Content revision limit reached.", {
      statusCode: 409,
      code: "CONFLICT",
    });
  }

  record.set({
    contentVersion: nextContentVersion(currentVersion),
    ...clearedApproval(),
  });
}

function dto(kind: Kind, record: RecordDocument, actor: Principal) {
  requireContentReader(actor);

  const draftVisible = canReadDraft(record, actor);

  const content = draftVisible
    ? draftContent(kind, record)
    : publishedContent(kind, record);

  return {
    id: String(record._id),
    ...content,
    status: record.status,
    updatedAt: draftVisible ? record.updatedAt : record.publishedAt,
    version: draftVisible ? record.__v : null,
  };
}

function projectedDto(kind: Kind, row: CatalogProjection) {
  const content = contract(kind).safeParse(row.content);

  if (
    !content.success ||
    !(row.updatedAt instanceof Date) ||
    !Number.isFinite(row.updatedAt.getTime())
  ) {
    missing();
  }

  return {
    id: String(row._id),
    ...content.data,
    status: row.status,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

function workflowDto(record: RecordDocument) {
  return {
    id: String(record._id),
    status: record.status,
    assignedTo: record.assignedTo ? String(record.assignedTo) : null,
    contentVersion: record.contentVersion ?? null,
    approvedBy: record.approvedBy ? String(record.approvedBy) : null,
    approvedAt: record.approvedAt ?? null,
    approvedVersion: record.approvedVersion ?? null,
    embargoUntil: record.embargoUntil ?? null,
    publishedAt: record.publishedAt ?? null,
    version: record.__v,
    updatedAt: record.updatedAt,
  };
}

function reviewDto(kind: Kind, record: RecordDocument, actor: Principal) {
  requireDraftReviewer(record, actor);

  return {
    ...workflowDto(record),
    ...draftContent(kind, record),
    createdBy: String(record.createdBy),
    updatedBy: String(record.updatedBy),
  };
}

function visibilityFilter(actor: Principal) {
  return contentReadFilter(actor, "catalog");
}

function authorizedProjection(actor: Principal): PipelineStage.Project {
  const assigned = {
    $eq: ["$assignedTo", contentActorId(actor)],
  };

  return {
    $project: {
      _id: 1,
      status: 1,
      createdAt: 1,
      content: {
        $cond: [
          assigned,
          {
            title: "$title",
            slug: "$slug",
            summary: "$summary",
            body: "$body",
            details: "$details",
            sortOrder: "$sortOrder",
            relatedServiceIds: "$relatedServiceIds",
          },
          "$publishedSnapshot",
        ],
      },
      updatedAt: {
        $cond: [assigned, "$updatedAt", "$publishedAt"],
      },
      version: {
        $cond: [assigned, "$__v", null],
      },
    },
  };
}

async function find(
  kind: Kind,
  id: string,
  session: ClientSession,
  actor: Principal,
) {
  const record = await collection(kind)
    .findOne({
      ...visibilityFilter(actor),
      _id: id,
    })
    .session(session)
    .maxTimeMS(2000);

  if (!record) {
    missing();
  }

  return record;
}

async function findWorkflowRecord(
  kind: Kind,
  id: string,
  session: ClientSession,
) {
  const record = await collection(kind)
    .findOne({
      _id: id,
      deletedAt: null,
      status: {
        $in: activeStatuses,
      },
    })
    .session(session)
    .maxTimeMS(2000);

  if (!record) {
    missing();
  }

  return record;
}

function requireWorkflowAuthority(
  actor: Principal,
  action: WorkflowAction | "review",
): void {
  requireContentReader(actor);

  if (action === "assign" || action === "initialize_revision") {
    requireAssignmentAuthority(actor);
    return;
  }

  if (
    actor.recent !== true ||
    !(
      actor.roles.includes("super-admin") ||
      actor.roles.includes("administrator")
    ) ||
    !actor.permissions.includes("pages.publish")
  ) {
    deny();
  }
}

async function eligiblePrincipal(
  userId: Types.ObjectId,
  session: ClientSession,
): Promise<Principal | null> {
  const environment = process.env.NODE_ENV;

  const isTest = environment === "test";

  const isDevelopment =
    environment === "development" &&
    process.env.OPENMED_DEV_AUTH_ENABLED === "true";

  const isProduction =
    environment === "production";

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

  const user = await User.findOne({
    ...accountFilter,
    _id: userId,
  })
    .session(session)
    .maxTimeMS(2000);

  if (!user) {
    return null;
  }

  const enrolled = await MfaCredential.exists({
    userId,
    state: "verified",
  })
    .session(session)
    .maxTimeMS(2000);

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

async function requireAssignmentTarget(
  userId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const target = await eligiblePrincipal(userId, session);

  if (!target || !canReceiveAssignment(target)) {
    conflict();
  }

  await lockAccount(userId, session);
}

async function requireEligibleApprover(
  record: RecordDocument,
  session: ClientSession,
): Promise<void> {
  if (!(record.approvedBy instanceof Types.ObjectId)) {
    deny();
  }

  const approver = await eligiblePrincipal(record.approvedBy, session);

  if (
    !approver ||
    !(
      approver.roles.includes("super-admin") ||
      approver.roles.includes("administrator")
    ) ||
    !approver.permissions.includes("pages.read") ||
    !approver.permissions.includes("pages.publish")
  ) {
    deny();
  }

  await lockAccount(record.approvedBy, session);
}

async function relationships(
  input: Draft,
  session: ClientSession,
  publishing: boolean,
  actor: Principal,
) {
  requireContentReader(actor);

  const state = publishing
    ? {
        deletedAt: null,
        status: "published" as const,
      }
    : visibilityFilter(actor);

  if ("modules" in input.details) {
    const labels = input.details.modules;

    if (
      labels.some((label) => !/^([A-D]) - \S/.test(label)) ||
      new Set(labels.map((label) => label[0])).size !== labels.length
    ) {
      conflict();
    }
  }

  if (input.relatedServiceIds.length) {
    const dependencies = await collection("services")
      .find({
        ...state,
        _id: {
          $in: input.relatedServiceIds,
        },
      })
      .session(session)
      .maxTimeMS(2000);

    if (dependencies.length !== input.relatedServiceIds.length) {
      conflict();
    }

    for (const service of dependencies) {
      if (publishing) {
        publishedContent("services", service);

        service.increment();

        await service.save({
          session,
        });
      } else if (canReadDraft(service, actor)) {
        draftContent("services", service);
      } else {
        publishedContent("services", service);
      }
    }
  }

  if (!("tier" in input.details)) {
    return;
  }

  const selections = input.details.included ?? [];

  if (
    !selections.length ||
    new Set(selections.map((item) => item.key)).size !== selections.length
  ) {
    conflict();
  }

  for (const { programId, key } of selections) {
    const program = await collection("market-access")
      .findOne({
        ...state,
        _id: programId,
      })
      .session(session)
      .maxTimeMS(2000);

    if (!program) {
      conflict();
    }

    const content =
      publishing || !canReadDraft(program, actor)
        ? publishedContent("market-access", program)
        : draftContent("market-access", program);

    if (
      !("modules" in content.details) ||
      !content.details.modules.some((label) => label.startsWith(key + " - "))
    ) {
      conflict();
    }

    program.increment();

    await program.save({
      session,
    });
  }
}

async function checkDependents(
  kind: Kind,
  id: string,
  session: ClientSession,
  next?: Draft,
) {
  const options = {
    session,
    projection: {
      _id: 1,
    },
    maxTimeMS: 2000,
  };

  const live = {
    status: "published",
    deletedAt: null,
  };

  if (kind === "services" && !next) {
    for (const model of Object.values(registry)) {
      if (
        await model.collection.findOne(
          {
            ...live,
            "publishedSnapshot.relatedServiceIds": id,
          },
          options,
        )
      ) {
        conflict();
      }
    }
  }

  if (kind === "market-access") {
    const keys =
      next && "modules" in next.details
        ? next.details.modules.map((label) => label[0])
        : [];

    const reference = {
      programId: id,
      key: {
        $nin: keys,
      },
    };

    if (
      await Package.collection.findOne(
        {
          ...live,
          "publishedSnapshot.details.included": {
            $elemMatch: reference,
          },
        },
        options,
      )
    ) {
      conflict();
    }
  }
}

async function audit(
  kind: Kind,
  action: string,
  record: RecordDocument,
  actorId: Types.ObjectId,
  requestId: string,
  session: ClientSession,
): Promise<void> {
  const resourceType = auditResources[kind];

  await new AuditLog({
    action: resourceType + "." + action,
    resourceType,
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

export function catalogRoutes(
  authenticate: RequestHandler,
  protect: RequestHandler,
  cookie: SessionCookie,
): Router {
  const router = Router();

  router.use(authenticate);

  router.get("/:kind", async (req, res) => {
    requireContentReader(res.locals.actor);

    const kind = parse(kinds, req.params.kind);
    const model = collection(kind);

    const { search, page, limit, status, sort, order } = parse(
      query,
      req.query,
    );

    const result = await transaction(async (session) => {
      const actor = requireContentReader(
        await principal(cookie.read(req.headers.cookie) ?? "", session),
      );

      const pipeline: PipelineStage[] = [
        {
          $match: {
            ...visibilityFilter(actor),
            ...(status ? { status } : {}),
          },
        },
        authorizedProjection(actor),
      ];

      if (search) {
        pipeline.push({
          $match: {
            "content.title": {
              $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
              $options: "i",
            },
          },
        });
      }

      const sortField = sort === "title" ? "content.title" : sort;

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
                [sortField]: order === "asc" ? 1 : -1,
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

      const [result] = await model
        .aggregate<{
          total: { count: number }[];
          rows: CatalogProjection[];
        }>(pipeline)
        .session(session)
        .option({
          maxTimeMS: 2000,
        });

      return {
        total: result?.total[0]?.count ?? 0,
        rows: result?.rows.map((row) => projectedDto(kind, row)) ?? [],
      };
    });

    sendPaginated(
      res,
      result.rows,
      createPaginationMeta(result.total, page, limit),
    );
  });

  router.get("/:kind/:id/review", async (req, res) => {
    const initialActor = requireContentReader(res.locals.actor);

    requireWorkflowAuthority(initialActor, "review");

    const kind = parse(kinds, req.params.kind);
    const id = parse(idText, req.params.id);

    const result = await transaction(async (session) => {
      const actor = requireContentReader(
        await principal(cookie.read(req.headers.cookie) ?? "", session),
      );

      requireWorkflowAuthority(actor, "review");

      const record = await findWorkflowRecord(kind, id, session);

      return reviewDto(kind, record, actor);
    });

    res.setHeader("Cache-Control", "no-store");

    sendSuccess(res, result);
  });

  router.get("/:kind/:id", async (req, res) => {
    requireContentReader(res.locals.actor);

    const kind = parse(kinds, req.params.kind);
    const id = parse(idText, req.params.id);

    const result = await transaction(async (session) => {
      const actor = requireContentReader(
        await principal(cookie.read(req.headers.cookie) ?? "", session),
      );

      const record = await find(kind, id, session, actor);

      return dto(kind, record, actor);
    });

    sendSuccess(res, result);
  });

  function write(action: "create" | "edit"): RequestHandler {
    return async (req, res) => {
      authorize(res.locals.actor, action);

      const kind = parse(kinds, req.params.kind);
      const model = collection(kind);

      const id = action === "create" ? null : parse(idText, req.params.id);

      const schema = contract(kind);

      const expected = id
        ? parse(version.shape.expectedVersion, req.body?.expectedVersion)
        : null;

      const data =
        action === "create"
          ? parse(schema, req.body)
          : parse(schema.extend(version.shape), req.body);

      const result = await transaction(async (session) => {
        const actor = authorize(
          await principal(cookie.read(req.headers.cookie) ?? "", session),
          action,
        );

        requireContentReader(actor);

        const actorId = contentActorId(actor);

        await lockAccount(actorId, session);

        const record = id
          ? await find(kind, id, session, actor)
          : new model({
              createdBy: actorId,
              updatedBy: actorId,
              assignedTo: actorId,
              contentVersion: 1,
              status: "draft",
            });

        if (id) {
          requireDraftEditor(record, actor);
          requireContentVersion(record);

          if (record.__v !== expected) {
            conflict();
          }
        }

        const {
          title,
          slug,
          summary,
          body,
          details,
          sortOrder,
          relatedServiceIds,
        } = data;

        const nextDraft = schema.parse({
          title,
          slug,
          summary,
          body,
          details,
          sortOrder,
          relatedServiceIds,
        });

        if (record.status === "published" && slug !== record.slug) {
          conflict();
        }

        if (relatedServiceIds.includes(String(record._id))) {
          conflict();
        }

        const changed =
          !id || !isDeepStrictEqual(draftContent(kind, record), nextDraft);

        if (!changed) {
          return dto(kind, record, actor);
        }

        await relationships(nextDraft, session, false, actor);

        if (id) {
          advanceContentVersion(record);
        }

        record.set(nextDraft);

        record.set("updatedBy", actorId);

        await record.save({
          session,
        });

        await audit(
          kind,
          action,
          record,
          actorId,
          res.locals.requestId,
          session,
        );

        return dto(kind, record, actor);
      });

      if (!id) {
        sendCreated(res, result);
      } else {
        sendSuccess(res, result);
      }
    };
  }

  function workflow(action: WorkflowAction): RequestHandler {
    return async (req, res) => {
      const initialActor = requireContentReader(res.locals.actor);

      requireWorkflowAuthority(initialActor, action);

      const kind = parse(kinds, req.params.kind);
      const id = parse(idText, req.params.id);

      const input =
        action === "assign"
          ? parse(assignmentInput, req.body)
          : action === "approve"
            ? parse(approvalInput, req.body)
            : action === "set_embargo"
              ? parse(embargoInput, req.body)
              : parse(version, req.body);

      const result = await transaction(async (session) => {
        const actor = requireContentReader(
          await principal(cookie.read(req.headers.cookie) ?? "", session),
        );

        requireWorkflowAuthority(actor, action);

        const actorId = contentActorId(actor);

        await lockAccount(actorId, session);

        const record = await findWorkflowRecord(kind, id, session);

        if (record.__v !== input.expectedVersion) {
          conflict();
        }

        const now = new Date();

        switch (action) {
          case "assign": {
            requireAssignmentAuthority(actor);

            if (!("assignedTo" in input)) {
              conflict();
            }

            const assignment = parse(assignmentInput, input);

            const targetId = new Types.ObjectId(assignment.assignedTo);

            await requireAssignmentTarget(targetId, session);

            if (record.assignedTo?.equals(targetId)) {
              return workflowDto(record);
            }

            record.set({
              assignedTo: targetId,
              ...clearedApproval(),
            });

            break;
          }

          case "initialize_revision": {
            requireLegacyInitializer(record, actor);

            draftContent(kind, record);

            record.set({
              contentVersion: 1,
              ...clearedApproval(),
            });

            break;
          }

          case "approve": {
            requireRevisionApprover(record, actor);

            if (!("expectedContentVersion" in input)) {
              conflict();
            }

            const currentVersion = requireContentVersion(record);

            if (currentVersion !== input.expectedContentVersion) {
              conflict();
            }

            draftContent(kind, record);

            if (!(record.assignedTo instanceof Types.ObjectId)) {
              conflict();
            }

            await requireAssignmentTarget(record.assignedTo, session);

            record.set({
              approvedBy: actorId,
              approvedAt: now,
              approvedVersion: currentVersion,
            });

            break;
          }

          case "set_embargo": {
            requireDraftReviewer(record, actor);

            const embargo = parse(embargoInput, input);

            const embargoUntil =
              embargo.embargoUntil === null
                ? undefined
                : new Date(embargo.embargoUntil);

            if (embargoUntil && !Number.isFinite(embargoUntil.getTime())) {
              conflict();
            }

            if (record.embargoUntil?.getTime() === embargoUntil?.getTime()) {
              return workflowDto(record);
            }

            record.set({
              embargoUntil,
              ...clearedApproval(),
            });

            break;
          }

          case "publish": {
            requireRevisionPublisher(record, actor, now);

            await requireEligibleApprover(record, session);

            if (!(record.assignedTo instanceof Types.ObjectId)) {
              conflict();
            }

            await requireAssignmentTarget(record.assignedTo, session);

            const next = draftContent(kind, record);

            if (next.relatedServiceIds.includes(String(record._id))) {
              conflict();
            }

            await checkDependents(kind, String(record._id), session, next);

            await relationships(next, session, true, actor);

            requireRevisionPublisher(record, actor, new Date());

            record.set({
              publishedSnapshot: next,
              publishedAt: new Date(),
              status: "published",
            });

            break;
          }

          case "unpublish": {
            requirePublicationWithdrawal(record, actor);

            await checkDependents(kind, String(record._id), session);

            record.set({
              publishedSnapshot: undefined,
              publishedAt: undefined,
              status: "draft",
              ...clearedApproval(),
            });

            break;
          }
        }

        record.increment();

        await record.save({
          session,
        });

        await audit(
          kind,
          action,
          record,
          actorId,
          res.locals.requestId,
          session,
        );

        return workflowDto(record);
      });

      res.setHeader("Cache-Control", "no-store");

      sendSuccess(res, result);
    };
  }

  router.post("/:kind", protect, write("create"));

  router.patch("/:kind/:id", protect, write("edit"));

  router.post("/:kind/:id/assign", protect, workflow("assign"));

  router.post(
    "/:kind/:id/initialize-revision",
    protect,
    workflow("initialize_revision"),
  );

  router.post("/:kind/:id/approve", protect, workflow("approve"));

  router.post("/:kind/:id/embargo", protect, workflow("set_embargo"));

  router.post("/:kind/:id/publish", protect, workflow("publish"));

  router.post("/:kind/:id/unpublish", protect, workflow("unpublish"));

  return router;
}
