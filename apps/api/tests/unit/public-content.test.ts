import express from "express";
import mongoose, { Types } from "mongoose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import {
  errorMiddleware,
} from "../../src/middlewares/error.middleware.js";

import {
  publicKinds,
  type PublicKind,
} from "../../src/modules/content/public.contract.js";

import {
  publicContentRoutes,
} from "../../src/modules/content/public.routes.js";

import "../fixtures/auth-store.js";

const body = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Published content.",
        },
      ],
    },
  ],
};

const contentDetails = {
  services: {
    category: "regulatory",
  },

  technologies: {
    application: "Synthetic technology",
  },

  "market-access": {
    modules: ["A - Product introduction"],
  },

  packages: {
    tier: "Starter",
    features: ["Synthetic feature"],
  },

  posts: {
    tags: ["medical-devices"],
  },

  "case-studies": {
    challenge: "Synthetic challenge",
    outcome: "Synthetic outcome",
  },

  "training-programs": {
    audience: "Healthcare professionals",
    durationMinutes: 120,
  },
} satisfies Record<PublicKind, object>;

function fixture() {
  const app = express();

  app.use(express.json());
  app.use("/public", publicContentRoutes());
  app.use(errorMiddleware);

  return request(app);
}

function aggregateReads(...results: unknown[]) {
  const aggregate = vi
    .spyOn(mongoose.Aggregate.prototype, "exec")
    .mockRejectedValue(
      new Error("Unexpected aggregation"),
    );

  for (const result of results) {
    aggregate.mockResolvedValueOnce(result);
  }

  return aggregate;
}

function publication(
  kind: PublicKind,
  overrides: Record<string, unknown> = {},
) {
  return {
    publishedAt: new Date("2025-01-01T00:00:00.000Z"),

    publishedSnapshot: {
      title: "Published sample",
      slug: "sample",
      summary: "Published summary",
      body,
      details: contentDetails[kind],
      sortOrder: 1,
      relatedServiceIds: [],
      ...overrides,
    },
  };
}

describe("Public content routes", () => {
  it.each(publicKinds.options)(
    "returns published list content for %s without authentication",
    async (kind) => {
      const client = fixture();

      const aggregate = aggregateReads([
        {
          total: [{ count: 1 }],
          rows: [publication(kind)],
        },
      ]);

      const response = await client
        .get("/public/" + kind)
        .expect(200)
        .expect("Cache-Control", "no-store");

      expect(response.body.success).toBe(true);

      expect(response.body.data).toHaveLength(1);

      const item = response.body.data[0];

      expect(item.title).toBe("Published sample");
      expect(item.slug).toBe("sample");
      expect(item.summary).toBe("Published summary");

      expect(item).not.toHaveProperty("body");
      expect(item).not.toHaveProperty("_id");
      expect(item).not.toHaveProperty("relatedServiceIds");

      expect(aggregate).toHaveBeenCalledTimes(1);
    },
  );

  it("returns only the published snapshot", async () => {
    const client = fixture();

    const record = {
      ...publication("posts"),

      title: "Private draft title",
      createdBy: new Types.ObjectId(),
      approvedBy: new Types.ObjectId(),
      assignedTo: new Types.ObjectId(),
      passwordHash: "private-value",
      contentVersion: 3,
    };

    aggregateReads([record]);

    const response = await client
      .get("/public/posts/sample")
      .expect(200);

    expect(response.body.data.title).toBe(
      "Published sample",
    );

    expect(response.body.data.body).toEqual(body);

    expect(response.text).not.toContain(
      "Private draft title",
    );

    expect(response.text).not.toContain(
      "private-value",
    );

    for (const field of [
      "_id",
      "createdBy",
      "approvedBy",
      "assignedTo",
      "contentVersion",
      "passwordHash",
      "publishedSnapshot",
      "relatedServiceIds",
    ]) {
      expect(response.body.data).not.toHaveProperty(
        field,
      );
    }
  });

  it("uses published visibility and snapshot search filters", async () => {
    const client = fixture();

    const aggregate = aggregateReads([
      {
        total: [],
        rows: [],
      },
    ]);

    await client
      .get("/public/posts?search=.*")
      .expect(200);

    const query = aggregate.mock.contexts[0] as
      mongoose.Aggregate<unknown[]>;

    const pipeline = query.pipeline();

    expect(pipeline[0]).toMatchObject({
      $match: {
        deletedAt: null,
        status: "published",
        publishedAt: {
          $type: "date",
        },
        publishedSnapshot: {
          $type: "object",
        },
      },
    });

    expect(pipeline[1]).toEqual({
      $match: {
        "publishedSnapshot.title": {
          $regex: "\\.\\*",
          $options: "i",
        },
      },
    });
  });

  it("returns an empty list when nothing is published", async () => {
    const client = fixture();

    aggregateReads([
      {
        total: [],
        rows: [],
      },
    ]);

    const response = await client
      .get("/public/case-studies")
      .expect(200);

    expect(response.body.data).toEqual([]);

    expect(response.body.pagination.total).toBe(0);
  });

  it.each([
    "?page=0",
    "?page=1001",
    "?limit=25",
    "?limit=-1",
    "?status=draft",
    "?includePrivate=true",
    "?search[$ne]=sample",
  ])(
    "rejects unsupported or invalid list query %s",
    async (query) => {
      const client = fixture();

      const aggregate = aggregateReads();

      await client
        .get("/public/posts" + query)
        .expect(422);

      expect(aggregate).not.toHaveBeenCalled();
    },
  );

  it("returns 404 for unavailable published content", async () => {
    const client = fixture();

    aggregateReads([]);

    await client
      .get("/public/posts/sample")
      .expect(404);
  });

  it("rejects malformed published snapshots", async () => {
    const client = fixture();

    aggregateReads([
      {
        publishedAt: new Date(),
        publishedSnapshot: {
          title: "Incomplete snapshot",
        },
      },
    ]);

    await client
      .get("/public/posts/sample")
      .expect(404);
  });

  it("rejects snapshots with unexpected private fields", async () => {
    const client = fixture();

    aggregateReads([
      publication("posts", {
        approvedBy: "private-reference",
      }),
    ]);

    const response = await client
      .get("/public/posts/sample")
      .expect(404);

    expect(response.text).not.toContain(
      "private-reference",
    );
  });

  it("rejects future-dated publications", async () => {
    const client = fixture();

    aggregateReads([
      {
        ...publication("posts"),
        publishedAt: new Date(Date.now() + 60000),
      },
    ]);

    await client
      .get("/public/posts/sample")
      .expect(404);
  });

  it("rejects ambiguous published slugs", async () => {
    const client = fixture();

    aggregateReads([
      publication("posts"),
      publication("posts"),
    ]);

    await client
      .get("/public/posts/sample")
      .expect(404);
  });

  it("resolves published relations without exposing database identifiers", async () => {
    const client = fixture();

    const serviceId = new Types.ObjectId();
    const programId = new Types.ObjectId();

    const aggregate = aggregateReads(
      [
        publication("packages", {
          relatedServiceIds: [
            serviceId.toHexString(),
          ],
          details: {
            tier: "Starter",
            features: ["Registration support"],
            included: [
              {
                programId: programId.toHexString(),
                key: "A",
              },
            ],
          },
        }),
      ],
      [
        {
          _id: serviceId,
          ...publication("services", {
            title: "Registration",
            slug: "registration",
          }),
        },
      ],
      [
        {
          _id: programId,
          ...publication("market-access", {
            title: "Market entry",
            slug: "market-entry",
          }),
        },
      ],
    );

    const response = await client
      .get("/public/packages/sample")
      .expect(200);

    expect(
      response.body.data.relatedServices,
    ).toEqual([
      {
        slug: "registration",
        title: "Registration",
      },
    ]);

    expect(
      response.body.data.includedPrograms,
    ).toEqual([
      {
        slug: "market-entry",
        title: "Market entry",
        key: "A",
        module: "A - Product introduction",
      },
    ]);

    expect(response.text).not.toContain(
      serviceId.toHexString(),
    );

    expect(response.text).not.toContain(
      programId.toHexString(),
    );

    expect(response.body.data.details).not.toHaveProperty(
      "included",
    );

    expect(aggregate).toHaveBeenCalledTimes(3);
  });

  it("omits related content without an available publication", async () => {
    const client = fixture();

    const serviceId = new Types.ObjectId();

    aggregateReads(
      [
        publication("technologies", {
          relatedServiceIds: [
            serviceId.toHexString(),
          ],
        }),
      ],
      [],
    );

    const response = await client
      .get("/public/technologies/sample")
      .expect(200);

    expect(
      response.body.data.relatedServices,
    ).toEqual([]);

    expect(response.text).not.toContain(
      serviceId.toHexString(),
    );
  });

  it("does not return partial list data after invalid publication validation", async () => {
    const client = fixture();

    aggregateReads([
      {
        total: [{ count: 2 }],
        rows: [
          publication("posts"),
          {
            publishedAt: new Date(),
            publishedSnapshot: {},
          },
        ],
      },
    ]);

    const response = await client
      .get("/public/posts")
      .expect(503);

    expect(response.body.success).toBe(false);

    expect(response.body).not.toHaveProperty("data");
  });

  it("does not accept public content mutations", async () => {
    const client = fixture();

    const aggregate = aggregateReads();

    await client
      .post("/public/posts")
      .send({})
      .expect(404);

    await client
      .patch("/public/posts/sample")
      .send({})
      .expect(404);

    await client
      .delete("/public/posts/sample")
      .expect(404);

    expect(aggregate).not.toHaveBeenCalled();
  });

  it("does not expose unsupported collections", async () => {
    const client = fixture();

    const aggregate = aggregateReads();

    await client
      .get("/public/users")
      .expect(404);

    await client
      .get("/public/sessions")
      .expect(404);

    expect(aggregate).not.toHaveBeenCalled();
  });
});