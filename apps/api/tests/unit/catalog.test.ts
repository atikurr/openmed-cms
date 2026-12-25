import { randomUUID } from "node:crypto";

import express, { type RequestHandler } from "express";
import mongoose, { Types } from "mongoose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import * as authorization from "../../src/modules/auth/authorization.js";
import { matrix, type Principal } from "../../src/modules/auth/permissions.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";

import {
  canApproveRevision,
  canEditDraft,
  canManageAssignments,
  canPublishRevision,
  canReadDraft,
  canReceiveAssignment,
  canReviewDraft,
  canWithdrawPublication,
  contentReadFilter,
} from "../../src/modules/content/access.policy.js";

import { catalogRoutes } from "../../src/modules/content/catalog.js";
import { Technology } from "../../src/modules/content/content.model.js";
import { dashboardRoutes } from "../../src/modules/content/dashboard.js";

import { reads } from "../fixtures/auth-store.js";

const input = {
  title: "Sample",
  slug: "sample",
  summary: "Synthetic",
  sortOrder: 1,
  details: {
    application: "Test",
  },
  relatedServiceIds: [],
  body: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Test",
          },
        ],
      },
    ],
  },
};

const kinds = [
  "services",
  "technologies",
  "market-access",
  "packages",
  "posts",
  "case-studies",
  "training-programs",
] as const;

const workflowActions = [
  "assign",
  "initialize-revision",
  "approve",
  "embargo",
  "publish",
  "unpublish",
] as const;

function makeActor(role: keyof typeof matrix = "administrator"): Principal {
  return {
    id: String(new Types.ObjectId()),
    roles: [role],
    permissions: [...matrix[role]],
    recent: true,
  };
}

function fixture(role: keyof typeof matrix = "administrator") {
  const actor = makeActor(role);

  const principal = vi
    .spyOn(authorization, "principal")
    .mockResolvedValue(actor);

  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.actor = actor;
    res.locals.requestId = randomUUID();
    next();
  };

  const app = express();

  app.use(express.json());

  app.use("/dashboard", dashboardRoutes(authenticate));

  app.use(
    catalogRoutes(
      authenticate,
      (_req, _res, next) => next(),
      sessionCookie("development", "http://localhost:3000"),
    ),
  );

  app.use(errorMiddleware);

  return {
    actor,
    principal,
    client: request(app),
  };
}

function aggregateReads(...results: unknown[]) {
  const aggregate = vi
    .spyOn(mongoose.Aggregate.prototype, "exec")
    .mockRejectedValue(new Error("Unexpected aggregation"));

  for (const result of results) {
    aggregate.mockResolvedValueOnce(result);
  }

  return aggregate;
}

function makeRecord(owner: Principal, overrides: Record<string, unknown> = {}) {
  const ownerId = new Types.ObjectId(owner.id);

  return new Technology({
    ...input,
    status: "draft",
    assignedTo: ownerId,
    createdBy: ownerId,
    updatedBy: ownerId,
    contentVersion: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    __v: 0,
    ...overrides,
  });
}

function reviewRecord(owner: Principal) {
  const ownerId = new Types.ObjectId(owner.id);

  return {
    assignedTo: ownerId,
    createdBy: ownerId,
    updatedBy: ownerId,
    contentVersion: 1,
    status: "draft",
  };
}

describe("Catalog route permissions", () => {
  it.each(Object.keys(matrix) as (keyof typeof matrix)[])(
    "checks catalog operations for %s",
    async (role) => {
      const { client, actor } = fixture(role);

      const read = actor.permissions.includes("pages.read");

      const edit = read && actor.permissions.includes("pages.edit");

      const administrator = role === "super-admin" || role === "administrator";

      const assign = administrator && edit;

      const publish =
        administrator && read && actor.permissions.includes("pages.publish");

      const aggregate = aggregateReads(
        ...kinds.map(() => [
          {
            total: [],
            rows: [],
          },
        ]),
      );

      if (!read) {
        const dashboard = await client.get("/dashboard/summary").expect(200);

        expect(dashboard.body.data.metrics).toEqual({});
      }

      for (const kind of kinds) {
        const path = "/" + kind;

        await client.get(path).expect(read ? 200 : 403);

        await client.get(path + "/invalid").expect(read ? 422 : 403);

        await client.get(path + "/invalid/review").expect(publish ? 422 : 403);

        await client
          .post(path)
          .send({})
          .expect(edit ? 422 : 403);

        await client
          .patch(path + "/invalid")
          .send({})
          .expect(edit ? 422 : 403);

        for (const action of workflowActions) {
          const permitted =
            action === "assign" || action === "initialize-revision"
              ? assign
              : publish;

          await client
            .post(path + "/invalid/" + action)
            .send({})
            .expect(permitted ? 422 : 403);
        }
      }

      expect(aggregate).toHaveBeenCalledTimes(read ? kinds.length : 0);
    },
  );

  it("cannot use write grants without read access", async () => {
    const { client, actor } = fixture();

    actor.permissions = ["pages.edit", "pages.publish"];

    await client.post("/technologies").send(input).expect(403);

    await client.post("/services/invalid/publish").send({}).expect(403);
  });

  it("rejects a revoked principal at write time", async () => {
    const { client, principal } = fixture();

    principal.mockResolvedValue(null);

    await client.post("/technologies").send(input).expect(401);
  });

  it("rejects a revoked principal at list time", async () => {
    const { client, principal } = fixture();

    const aggregate = aggregateReads();

    principal.mockResolvedValue(null);

    await client.get("/technologies").expect(401);

    expect(aggregate).not.toHaveBeenCalled();
  });

  it("rejects a revoked principal at detail time", async () => {
    const { client, principal } = fixture();

    const query = reads();

    principal.mockResolvedValue(null);

    await client.get("/technologies/" + new Types.ObjectId()).expect(401);

    expect(query).not.toHaveBeenCalled();
  });

  it("rejects a revoked principal during workflow execution", async () => {
    const { client, principal } = fixture();

    principal.mockResolvedValue(null);

    await client
      .post("/technologies/" + new Types.ObjectId() + "/publish")
      .send({
        expectedVersion: 0,
      })
      .expect(401);
  });
});

describe("Catalog draft and snapshot visibility", () => {
  it("returns projected content without private actor references", async () => {
    const { client, actor } = fixture();

    const record = makeRecord(actor);

    aggregateReads([
      {
        total: [{ count: 1 }],
        rows: [
          {
            _id: record._id,
            content: input,
            status: "draft",
            updatedAt: new Date(),
            version: 0,
          },
        ],
      },
    ]);

    const response = await client
      .get("/technologies?search=sample&status=draft")
      .expect(200);

    expect(response.body.data).toHaveLength(1);

    const item = response.body.data[0];

    expect(item.id).toBe(String(record._id));
    expect(item.title).toBe(input.title);
    expect(item.version).toBe(0);

    for (const field of [
      "createdBy",
      "updatedBy",
      "assignedTo",
      "approvedBy",
      "approvedAt",
      "approvedVersion",
      "contentVersion",
      "publishedSnapshot",
    ]) {
      expect(item).not.toHaveProperty(field);
    }
  });

  it("returns an assigned draft to its owner", async () => {
    const { client, actor } = fixture("content-editor");

    const record = makeRecord(actor);

    reads(record);

    const response = await client
      .get("/technologies/" + record._id)
      .expect(200);

    expect(response.body.data.title).toBe(input.title);
    expect(response.body.data.version).toBe(0);
    expect(response.body.data).not.toHaveProperty("assignedTo");
  });

  it("rejects another actor's private draft", async () => {
    const { client } = fixture("content-editor");

    const owner = makeActor("content-editor");

    const record = makeRecord(owner);

    const query = reads(null);

    await client.get("/technologies/" + record._id).expect(404);

    expect(query).toHaveBeenCalledTimes(1);
  });

  it("does not expose an unassigned legacy draft", async () => {
    const { client, actor } = fixture("super-admin");

    const record = makeRecord(actor, {
      assignedTo: undefined,
      contentVersion: undefined,
    });

    reads(null);

    await client.get("/technologies/" + record._id).expect(404);
  });

  it("returns only the published snapshot to an unassigned reader", async () => {
    const { client } = fixture("seo-manager");

    const owner = makeActor("content-editor");

    const record = makeRecord(owner, {
      title: "Private unpublished revision",
      status: "published",
      publishedAt: new Date(),
      publishedSnapshot: input,
      __v: 3,
    });

    reads(record);

    const response = await client
      .get("/technologies/" + record._id)
      .expect(200);

    expect(response.body.data.title).toBe(input.title);
    expect(response.body.data.version).toBeNull();

    expect(response.text).not.toContain("Private unpublished revision");

    expect(response.body.data).not.toHaveProperty("publishedSnapshot");
  });

  it("rejects a malformed published snapshot", async () => {
    const { client } = fixture("seo-manager");

    const owner = makeActor("content-editor");

    const record = makeRecord(owner, {
      status: "published",
      publishedAt: new Date(),
      publishedSnapshot: {
        title: "Incomplete snapshot",
      },
    });

    reads(record);

    await client.get("/technologies/" + record._id).expect(404);
  });
});

describe("Catalog writes and workflow enforcement", () => {
  it("creates content assigned to the authenticated actor", async () => {
    const { client, actor } = fixture("content-editor");

    const response = await client.post("/technologies").send(input).expect(201);

    expect(response.body.data.status).toBe("draft");

    expect(response.body.data.title).toBe(input.title);

    expect(response.body.data).not.toHaveProperty("assignedTo");

    const filter = contentReadFilter(actor, "catalog");

    expect(filter.$or[0]).toEqual({
      assignedTo: new Types.ObjectId(actor.id),
    });
  });

  it("rejects client-supplied assignment and approval fields", async () => {
    const { client, actor } = fixture("content-editor");

    await client
      .post("/technologies")
      .send({
        ...input,
        assignedTo: actor.id,
        approvedBy: actor.id,
        approvedVersion: 1,
      })
      .expect(422);
  });

  it("rejects stale document versions", async () => {
    const { client, actor } = fixture("content-editor");

    const record = makeRecord(actor);

    reads(record);

    await client
      .patch("/technologies/" + record._id)
      .send({
        ...input,
        expectedVersion: 2,
      })
      .expect(409);

    expect(record.contentVersion).toBe(1);
  });

  it("invalidates approval when draft content changes", async () => {
    const { client, actor } = fixture("content-editor");

    const reviewer = makeActor("administrator");

    const record = makeRecord(actor, {
      approvedBy: new Types.ObjectId(reviewer.id),
      approvedAt: new Date(),
      approvedVersion: 1,
    });

    reads(record);

    const response = await client
      .patch("/technologies/" + record._id)
      .send({
        ...input,
        title: "Updated synthetic draft",
        expectedVersion: 0,
      })
      .expect(200);

    expect(response.body.data.title).toBe("Updated synthetic draft");

    expect(record.contentVersion).toBe(2);
    expect(record.approvedBy).toBeUndefined();
    expect(record.approvedAt).toBeUndefined();
    expect(record.approvedVersion).toBeUndefined();
  });

  it("rejects publication without independent approval", async () => {
    const { client } = fixture("administrator");

    const owner = makeActor("content-editor");

    const record = makeRecord(owner);

    reads(record);

    await client
      .post("/technologies/" + record._id + "/publish")
      .send({
        expectedVersion: 0,
      })
      .expect(403);

    expect(record.status).toBe("draft");
    expect(record.publishedSnapshot).toBeUndefined();
  });

  it("rejects approval by the original creator", async () => {
    const { client, actor } = fixture("administrator");

    const record = makeRecord(actor);

    reads(record);

    await client
      .post("/technologies/" + record._id + "/approve")
      .send({
        expectedVersion: 0,
        expectedContentVersion: 1,
      })
      .expect(403);

    expect(record.approvedBy).toBeUndefined();
  });

  it("rejects approval for a stale content revision", async () => {
    const { client } = fixture("administrator");

    const owner = makeActor("content-editor");

    const record = makeRecord(owner);

    reads(record);

    await client
      .post("/technologies/" + record._id + "/approve")
      .send({
        expectedVersion: 0,
        expectedContentVersion: 2,
      })
      .expect(409);

    expect(record.approvedBy).toBeUndefined();
  });

  it("rejects sensitive workflow access without recent TOTP", async () => {
    const { client, actor } = fixture("administrator");

    actor.recent = false;

    const path = "/technologies/" + new Types.ObjectId();

    await client.get(path + "/review").expect(403);

    for (const action of workflowActions) {
      await client
        .post(path + "/" + action)
        .send({
          expectedVersion: 0,
        })
        .expect(403);
    }
  });

  it("rejects withdrawal of an unpublished draft", async () => {
    const { client } = fixture("administrator");

    const owner = makeActor("content-editor");

    const record = makeRecord(owner);

    reads(record);

    await client
      .post("/technologies/" + record._id + "/unpublish")
      .send({
        expectedVersion: 0,
      })
      .expect(403);

    expect(record.status).toBe("draft");
  });
});

describe("Content access policy", () => {
  it("allows draft access only to the assigned actor", () => {
    const owner = makeActor("content-editor");
    const other = makeActor("content-editor");
    const administrator = makeActor("super-admin");

    const record = reviewRecord(owner);

    expect(canReadDraft(record, owner)).toBe(true);
    expect(canEditDraft(record, owner)).toBe(true);

    expect(canReadDraft(record, other)).toBe(false);
    expect(canEditDraft(record, other)).toBe(false);

    expect(canReadDraft(record, administrator)).toBe(false);
  });

  it("denies ordinary access to unassigned legacy content", () => {
    const actor = makeActor("super-admin");

    const record = {
      ...reviewRecord(actor),
      assignedTo: undefined,
      contentVersion: undefined,
    };

    expect(canReadDraft(record, actor)).toBe(false);
    expect(canEditDraft(record, actor)).toBe(false);
    expect(canReviewDraft(record, actor)).toBe(false);
  });

  it("denies access to deleted content", () => {
    const actor = makeActor("administrator");

    const record = {
      ...reviewRecord(actor),
      deletedAt: new Date(),
    };

    expect(canReadDraft(record, actor)).toBe(false);
    expect(canEditDraft(record, actor)).toBe(false);
    expect(canReviewDraft(record, actor)).toBe(false);
  });

  it("requires a valid content version before editing", () => {
    const owner = makeActor("content-editor");

    const record = {
      ...reviewRecord(owner),
      contentVersion: undefined,
    };

    expect(canReadDraft(record, owner)).toBe(true);
    expect(canEditDraft(record, owner)).toBe(false);
  });

  it.each(Object.keys(matrix) as (keyof typeof matrix)[])(
    "checks assignment authority for %s",
    (role) => {
      const actor = makeActor(role);

      const expectedManager =
        role === "super-admin" || role === "administrator";

      const expectedRecipient =
        actor.permissions.includes("pages.read") &&
        actor.permissions.includes("pages.edit");

      expect(canManageAssignments(actor)).toBe(expectedManager);

      expect(canReceiveAssignment(actor)).toBe(expectedRecipient);

      expect(
        canManageAssignments({
          ...actor,
          recent: false,
        }),
      ).toBe(false);
    },
  );

  it("requires an independent reviewer", () => {
    const owner = makeActor("administrator");
    const reviewer = makeActor("administrator");

    const record = reviewRecord(owner);

    expect(canReviewDraft(record, reviewer)).toBe(true);

    expect(canApproveRevision(record, reviewer)).toBe(true);

    expect(canApproveRevision(record, owner)).toBe(false);

    expect(
      canApproveRevision(
        {
          ...record,
          updatedBy: new Types.ObjectId(reviewer.id),
        },
        reviewer,
      ),
    ).toBe(false);
  });

  it("does not permit self-approval after reassignment", () => {
    const creator = makeActor("administrator");
    const assignee = makeActor("content-editor");

    const record = {
      ...reviewRecord(creator),
      assignedTo: new Types.ObjectId(assignee.id),
    };

    expect(canApproveRevision(record, creator)).toBe(false);
  });

  it("requires current independent approval before publication", () => {
    const owner = makeActor("content-editor");
    const reviewer = makeActor("administrator");

    const record = reviewRecord(owner);

    const now = new Date();

    expect(canPublishRevision(record, reviewer, now)).toBe(false);

    const approved = {
      ...record,
      approvedBy: new Types.ObjectId(reviewer.id),
      approvedAt: new Date(now.getTime() - 1000),
      approvedVersion: 1,
    };

    expect(canPublishRevision(approved, reviewer, now)).toBe(true);

    expect(
      canPublishRevision(
        {
          ...approved,
          contentVersion: 2,
        },
        reviewer,
        now,
      ),
    ).toBe(false);

    expect(
      canPublishRevision(
        {
          ...approved,
          approvedBy: new Types.ObjectId(owner.id),
        },
        reviewer,
        now,
      ),
    ).toBe(false);
  });

  it("rejects future-dated approval", () => {
    const owner = makeActor("content-editor");
    const reviewer = makeActor("administrator");

    const now = new Date();

    const record = {
      ...reviewRecord(owner),
      approvedBy: new Types.ObjectId(reviewer.id),
      approvedAt: new Date(now.getTime() + 60000),
      approvedVersion: 1,
    };

    expect(canPublishRevision(record, reviewer, now)).toBe(false);
  });

  it("enforces the publication embargo", () => {
    const owner = makeActor("content-editor");
    const reviewer = makeActor("administrator");

    const now = new Date();

    const record = {
      ...reviewRecord(owner),
      approvedBy: new Types.ObjectId(reviewer.id),
      approvedAt: new Date(now.getTime() - 60000),
      approvedVersion: 1,
      embargoUntil: new Date(now.getTime() + 60000),
    };

    expect(canPublishRevision(record, reviewer, now)).toBe(false);

    expect(
      canPublishRevision(record, reviewer, new Date(now.getTime() + 120000)),
    ).toBe(true);
  });

  it("requires recent administrator authority for withdrawal", () => {
    const owner = makeActor("content-editor");
    const reviewer = makeActor("administrator");

    const record = {
      ...reviewRecord(owner),
      status: "published",
    };

    expect(canWithdrawPublication(record, reviewer)).toBe(true);

    expect(canWithdrawPublication(record, owner)).toBe(false);

    expect(
      canWithdrawPublication(record, {
        ...reviewer,
        recent: false,
      }),
    ).toBe(false);
  });

  it("constructs domain-specific published visibility filters", () => {
    const actor = makeActor("seo-manager");

    const catalog = contentReadFilter(actor, "catalog");

    const pages = contentReadFilter(actor, "pages");

    expect(catalog.deletedAt).toBeNull();

    expect(catalog.$or[0]).toEqual({
      assignedTo: new Types.ObjectId(actor.id),
    });

    expect(catalog.$or[1]).toMatchObject({
      status: "published",
      publishedAt: {
        $type: "date",
      },
      publishedSnapshot: {
        $type: "object",
      },
    });

    expect(pages.$or[1]).toMatchObject({
      status: "published",
      publishedAt: {
        $type: "date",
      },
      publishedRevisionId: {
        $type: "objectId",
      },
    });
  });
});

describe("Dashboard authorization and metric aggregation", () => {
  it.each(["sales-manager", "support-agent"] as const)(
    "returns no content metrics for %s",
    async (role) => {
      const { client } = fixture(role);

      const aggregate = aggregateReads();

      const response = await client.get("/dashboard/summary").expect(200);

      expect(response.body.data.metrics).toEqual({});

      expect(aggregate).not.toHaveBeenCalled();
    },
  );

  it("returns authorized aggregate counts", async () => {
    const { client } = fixture("content-editor");

    const aggregate = aggregateReads(
      [
        { _id: "draft", count: 2 },
        { _id: "published", count: 3 },
      ],
      [
        { _id: "draft", count: 1 },
        { _id: "published", count: 4 },
      ],
      [{ _id: "published", count: 2 }],
      [{ _id: "published", count: 1 }],
      [],
      [
        { _id: "draft", count: 3 },
        { _id: "published", count: 5 },
      ],
      [
        { _id: "draft", count: 2 },
        { _id: "published", count: 4 },
      ],
      [
        { _id: "draft", count: 1 },
        { _id: "published", count: 3 },
      ],
    );

    const response = await client.get("/dashboard/summary").expect(200);

    expect(response.body.data.metrics).toEqual({
      pages: 5,
      pagesPublished: 3,
      pagesDraft: 2,

      services: 5,
      servicesPublished: 4,
      servicesDraft: 1,

      technologies: 2,
      technologiesPublished: 2,
      technologiesDraft: 0,

      programs: 1,
      programsPublished: 1,
      programsDraft: 0,

      packages: 0,
      packagesPublished: 0,
      packagesDraft: 0,

      posts: 8,
      postsPublished: 5,
      postsDraft: 3,

      caseStudies: 6,
      caseStudiesPublished: 4,
      caseStudiesDraft: 2,

      trainingPrograms: 4,
      trainingProgramsPublished: 3,
      trainingProgramsDraft: 1,
    });

    expect(aggregate).toHaveBeenCalledTimes(8);

    expect(Number.isFinite(Date.parse(response.body.data.updatedAt))).toBe(
      true,
    );
  });

  it("distinguishes authorized zero counts from restricted metrics", async () => {
    const { client } = fixture("seo-manager");

    const aggregate = aggregateReads([], [], [], [], [], [], [], []);

    const response = await client.get("/dashboard/summary").expect(200);

    expect(response.body.data.metrics).toEqual({
      pages: 0,
      pagesPublished: 0,
      pagesDraft: 0,

      services: 0,
      servicesPublished: 0,
      servicesDraft: 0,

      technologies: 0,
      technologiesPublished: 0,
      technologiesDraft: 0,

      programs: 0,
      programsPublished: 0,
      programsDraft: 0,

      packages: 0,
      packagesPublished: 0,
      packagesDraft: 0,

      posts: 0,
      postsPublished: 0,
      postsDraft: 0,

      caseStudies: 0,
      caseStudiesPublished: 0,
      caseStudiesDraft: 0,

      trainingPrograms: 0,
      trainingProgramsPublished: 0,
      trainingProgramsDraft: 0,
    });

    expect(aggregate).toHaveBeenCalledTimes(8);
  });

  it("fails closed when a content aggregation fails", async () => {
    const { client } = fixture("administrator");

    const aggregate = aggregateReads([], [], [], [], []);

    const response = await client.get("/dashboard/summary").expect(503);

    expect(response.body.success).toBe(false);

    expect(response.body).not.toHaveProperty("data");

    expect(aggregate).toHaveBeenCalledTimes(6);
  });
});
