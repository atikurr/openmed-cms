import mongoose from "mongoose";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { AppError } from "../../src/errors/app.error.js";

import {
  getPublicNews,
  listPublicNews,
} from "../../src/modules/news/news.public.service.js";

import type { PublicMediaImage } from "../../src/modules/media/media.public.contract.js";

/* =========================================================
   MEDIA RESOLVER MOCKS
========================================================= */

const { resolvePublicMediaImages, resolvePublicMediaImage } = vi.hoisted(
  () => ({
    resolvePublicMediaImages: vi.fn(),
    resolvePublicMediaImage: vi.fn(),
  }),
);

vi.mock("../../src/modules/media/media.public.service.js", () => ({
  resolvePublicMediaImages,
  resolvePublicMediaImage,
}));

/* =========================================================
   ISOLATED DATABASE SESSION
========================================================= */

const client = new mongoose.mongo.MongoClient(
  "mongodb://127.0.0.1:27017/openmed_test",
);

const session = client.startSession();

afterAll(async () => {
  await session.endSession();
  await client.close();
});

/* =========================================================
   SYNTHETIC TEST FIXTURES
========================================================= */

const firstId = "507f1f77bcf86cd799439011";
const secondId = "507f1f77bcf86cd799439012";
const unrelatedId = "507f1f77bcf86cd799439013";

const publishedAt = new Date("2026-01-01T00:00:00.000Z");
const now = new Date("2026-01-02T00:00:00.000Z");
const expiresAt = new Date("2026-01-03T00:00:00.000Z");

const body = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Example news content",
        },
      ],
    },
  ],
};

const firstImage: PublicMediaImage = {
  url: "https://res.cloudinary.com/openmed-test/image/upload/v1234567890/openmed/news/first-image.webp",
  alt: "First image",
  caption: "First caption",
  width: 1200,
  height: 630,
};

const secondImage: PublicMediaImage = {
  url: "https://res.cloudinary.com/openmed-test/image/upload/v1234567890/openmed/news/second-image.webp",
  alt: "Second image",
  caption: null,
  width: null,
  height: null,
};

const defaultQuery = {
  page: 1,
  limit: 12,
};

const expectedProjection = {
  _id: 0,
  slug: 1,
  status: 1,
  deletedAt: 1,
  publishedAt: 1,
  expiresAt: 1,
  publishedSnapshot: 1,
};

/* =========================================================
   PUBLICATION FIXTURE FACTORY
========================================================= */

function publication(
  slug = "example-news",
  mediaId: string | null = firstId,
  patch: Record<string, unknown> = {},
) {
  return {
    slug,
    status: "published",
    deletedAt: null,
    publishedAt,
    expiresAt,

    publishedSnapshot: {
      title: "Example news",
      slug,
      summary: "Example news summary",
      body,

      ...(mediaId === null ? {} : { featuredMediaId: mediaId }),
    },

    ...patch,
  };
}

function listResult(rows: unknown[], total = rows.length) {
  return [
    {
      total: total === 0 ? [] : [{ count: total }],
      rows,
    },
  ];
}

function expectedListItem(
  slug: string,
  featuredImage: PublicMediaImage | null,
) {
  return {
    title: "Example news",
    slug,
    summary: "Example news summary",
    publishedAt: publishedAt.toISOString(),
    featuredImage,
  };
}

/* =========================================================
   DATABASE EXECUTION MOCKS
========================================================= */

function mockAggregate(result: unknown[]) {
  return vi
    .spyOn(mongoose.Aggregate.prototype, "exec")
    .mockResolvedValue(result);
}

/* =========================================================
   TYPE-SAFE AGGREGATE CONTEXT
========================================================= */

function requireAggregateContext(context: unknown) {
  if (!(context instanceof mongoose.Aggregate)) {
    throw new Error("Expected a Mongoose aggregate context.");
  }

  return context;
}

/* =========================================================
   TEST LIFECYCLE
========================================================= */

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);

  resolvePublicMediaImages.mockReset();
  resolvePublicMediaImage.mockReset();

  resolvePublicMediaImages.mockResolvedValue(
    new Map<string, PublicMediaImage>(),
  );

  resolvePublicMediaImage.mockResolvedValue(null);

  vi.spyOn(mongoose.connection, "transaction").mockImplementation(
    async (operation) => {
      return operation(session);
    },
  );

  mockAggregate([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/* =========================================================
   PUBLIC NEWS LIST RESPONSE
========================================================= */

describe("Public news service list response", () => {
  it("returns an empty response when no aggregate result exists", async () => {
    await expect(listPublicNews(defaultQuery)).resolves.toEqual({
      total: 0,
      rows: [],
    });
  });

  it("returns an empty response for an empty publication page", async () => {
    mockAggregate(listResult([]));

    await expect(listPublicNews(defaultQuery)).resolves.toEqual({
      total: 0,
      rows: [],
    });
  });

  it("preserves the total count for an empty paginated result", async () => {
    mockAggregate(listResult([], 30));

    await expect(
      listPublicNews({
        page: 4,
        limit: 12,
      }),
    ).resolves.toEqual({
      total: 30,
      rows: [],
    });
  });

  it("returns the approved public list response", async () => {
    mockAggregate(listResult([publication()]));

    resolvePublicMediaImages.mockResolvedValue(
      new Map([[firstId, firstImage]]),
    );

    await expect(listPublicNews(defaultQuery)).resolves.toEqual({
      total: 1,
      rows: [expectedListItem("example-news", firstImage)],
    });
  });

  it("preserves the database total independently of page size", async () => {
    mockAggregate(listResult([publication()], 50));

    const result = await listPublicNews({
      page: 2,
      limit: 12,
    });

    expect(result.total).toBe(50);
    expect(result.rows).toHaveLength(1);
  });

  it("preserves publication ordering", async () => {
    mockAggregate(
      listResult([
        publication("first-news"),
        publication("second-news"),
        publication("third-news"),
      ]),
    );

    const result = await listPublicNews(defaultQuery);

    expect(result.rows.map((row) => row.slug)).toEqual([
      "first-news",
      "second-news",
      "third-news",
    ]);
  });
});

/* =========================================================
   BATCH FEATURED IMAGE INTEGRATION
========================================================= */

describe("Public news service batch media resolution", () => {
  it("resolves multiple featured images in one batch", async () => {
    mockAggregate(
      listResult([
        publication("first-news", firstId),
        publication("second-news", secondId),
      ]),
    );

    resolvePublicMediaImages.mockResolvedValue(
      new Map([
        [firstId, firstImage],
        [secondId, secondImage],
      ]),
    );

    const result = await listPublicNews(defaultQuery);

    expect(resolvePublicMediaImages).toHaveBeenCalledExactlyOnceWith(
      [firstId, secondId],
      session,
    );

    expect(resolvePublicMediaImage).not.toHaveBeenCalled();

    expect(result.rows).toEqual([
      expectedListItem("first-news", firstImage),
      expectedListItem("second-news", secondImage),
    ]);
  });

  it("maps images by reference rather than map insertion order", async () => {
    mockAggregate(
      listResult([
        publication("first-news", firstId),
        publication("second-news", secondId),
      ]),
    );

    resolvePublicMediaImages.mockResolvedValue(
      new Map([
        [secondId, secondImage],
        [firstId, firstImage],
      ]),
    );

    const result = await listPublicNews(defaultQuery);

    expect(result.rows[0]?.featuredImage).toEqual(firstImage);
    expect(result.rows[1]?.featuredImage).toEqual(secondImage);
  });

  it("supports repeated featured media references", async () => {
    mockAggregate(
      listResult([
        publication("first-news", firstId),
        publication("second-news", firstId),
      ]),
    );

    resolvePublicMediaImages.mockResolvedValue(
      new Map([[firstId, firstImage]]),
    );

    const result = await listPublicNews(defaultQuery);

    expect(resolvePublicMediaImages).toHaveBeenCalledExactlyOnceWith(
      [firstId, firstId],
      session,
    );

    expect(result.rows.map((row) => row.featuredImage)).toEqual([
      firstImage,
      firstImage,
    ]);
  });

  it("returns null for missing featured media", async () => {
    mockAggregate(listResult([publication()]));

    const result = await listPublicNews(defaultQuery);

    expect(result.rows[0]?.featuredImage).toBeNull();
  });

  it("returns null when no media reference exists", async () => {
    mockAggregate(listResult([publication("example-news", null)]));

    const result = await listPublicNews(defaultQuery);

    expect(resolvePublicMediaImages).toHaveBeenCalledExactlyOnceWith(
      [undefined],
      session,
    );

    expect(result.rows[0]?.featuredImage).toBeNull();
  });

  it("preserves available images when other images are unavailable", async () => {
    mockAggregate(
      listResult([
        publication("first-news", firstId),
        publication("second-news", secondId),
        publication("third-news", null),
      ]),
    );

    resolvePublicMediaImages.mockResolvedValue(
      new Map([[firstId, firstImage]]),
    );

    const result = await listPublicNews(defaultQuery);

    expect(result.rows.map((row) => row.featuredImage)).toEqual([
      firstImage,
      null,
      null,
    ]);
  });

  it("ignores unrelated resolved media", async () => {
    mockAggregate(listResult([publication()]));

    resolvePublicMediaImages.mockResolvedValue(
      new Map([[unrelatedId, secondImage]]),
    );

    const result = await listPublicNews(defaultQuery);

    expect(result.rows[0]?.featuredImage).toBeNull();
  });

  it("passes an empty batch for an empty publication page", async () => {
    mockAggregate(listResult([]));

    await listPublicNews(defaultQuery);

    expect(resolvePublicMediaImages).toHaveBeenCalledExactlyOnceWith(
      [],
      session,
    );
  });

  it("supports the maximum approved page size", async () => {
    const ids = Array.from({ length: 24 }, (_, index) =>
      (index + 1).toString(16).padStart(24, "0"),
    );

    mockAggregate(
      listResult(ids.map((id, index) => publication(`news-${index + 1}`, id))),
    );

    const result = await listPublicNews({
      page: 1,
      limit: 24,
    });

    expect(result.rows).toHaveLength(24);

    expect(resolvePublicMediaImages).toHaveBeenCalledExactlyOnceWith(
      ids,
      session,
    );
  });
});

/* =========================================================
   DATABASE QUERY CONTRACT
========================================================= */

describe("Public news service database queries", () => {
  it("uses the exact publication visibility filter", async () => {
    const pipeline = vi.spyOn(mongoose.Aggregate.prototype, "pipeline");

    const execution = mockAggregate([]);

    await listPublicNews(defaultQuery);

    const aggregate = requireAggregateContext(execution.mock.contexts[0]);

    expect(aggregate).toBeDefined();

    expect(aggregate.pipeline()[0]).toEqual({
      $match: {
        deletedAt: null,
        status: "published",

        publishedAt: {
          $type: "date",
          $lte: now,
        },

        publishedSnapshot: {
          $type: "object",
        },

        $or: [
          {
            expiresAt: {
              $exists: false,
            },
          },
          {
            expiresAt: {
              $type: "date",
              $gt: now,
            },
          },
        ],

        $expr: {
          $eq: ["$slug", "$publishedSnapshot.slug"],
        },
      },
    });

    expect(pipeline).toHaveBeenCalled();
  });

  it("uses deterministic sorting and bounded pagination", async () => {
    const execution = mockAggregate([]);

    await listPublicNews({
      page: 3,
      limit: 12,
    });

    const aggregate = requireAggregateContext(execution.mock.contexts[0]);

    expect(aggregate.pipeline()[1]).toEqual({
      $facet: {
        total: [
          {
            $count: "count",
          },
        ],

        rows: [
          {
            $sort: {
              publishedAt: -1,
              _id: 1,
            },
          },
          {
            $skip: 24,
          },
          {
            $limit: 12,
          },
          {
            $project: expectedProjection,
          },
        ],
      },
    });
  });

  it("searches only the published snapshot title", async () => {
    const execution = mockAggregate([]);

    await listPublicNews({
      ...defaultQuery,
      search: "medical",
    });

    const aggregate = requireAggregateContext(execution.mock.contexts[0]);

    expect(aggregate.pipeline()[1]).toEqual({
      $match: {
        "publishedSnapshot.title": {
          $regex: "medical",
          $options: "i",
        },
      },
    });
  });

  it.each([
    ["a.b", "a\\.b"],
    ["a*b", "a\\*b"],
    ["a+b", "a\\+b"],
    ["a?b", "a\\?b"],
    ["a(b)", "a\\(b\\)"],
    ["a[b]", "a\\[b\\]"],
    ["a|b", "a\\|b"],
    ["^abc$", "\\^abc\\$"],
    ["a\\b", "a\\\\b"],
  ])("escapes search expressions %#", async (search, expected) => {
    const execution = mockAggregate([]);

    await listPublicNews({
      ...defaultQuery,
      search,
    });

    const aggregate = requireAggregateContext(execution.mock.contexts[0]);

    expect(aggregate.pipeline()[1]).toEqual({
      $match: {
        "publishedSnapshot.title": {
          $regex: expected,
          $options: "i",
        },
      },
    });
  });

  it("does not add a search stage when search is absent", async () => {
    const execution = mockAggregate([]);

    await listPublicNews(defaultQuery);

    const aggregate = requireAggregateContext(execution.mock.contexts[0]);

    expect(aggregate.pipeline()).toHaveLength(2);
  });

  it("forwards the existing database session", async () => {
    const sessionSpy = vi.spyOn(mongoose.Aggregate.prototype, "session");

    await listPublicNews(defaultQuery);

    expect(sessionSpy).toHaveBeenCalledExactlyOnceWith(session);
  });

  it("uses bounded aggregate execution options", async () => {
    const optionSpy = vi.spyOn(mongoose.Aggregate.prototype, "option");

    await listPublicNews(defaultQuery);

    expect(optionSpy).toHaveBeenCalledExactlyOnceWith({
      maxTimeMS: 2000,
      allowDiskUse: false,
    });
  });

  it("uses the approved transaction consistency settings", async () => {
    await listPublicNews(defaultQuery);

    expect(mongoose.connection.transaction).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      {
        readPreference: "primary",
        readConcern: {
          level: "snapshot",
        },
        writeConcern: {
          w: "majority",
        },
      },
    );
  });
});

/* =========================================================
   PUBLIC NEWS DETAIL RESPONSE
========================================================= */

describe("Public news service detail response", () => {
  it("returns the approved public detail response", async () => {
    mockAggregate([publication()]);

    resolvePublicMediaImage.mockResolvedValue(firstImage);

    await expect(getPublicNews("example-news")).resolves.toEqual({
      ...expectedListItem("example-news", firstImage),
      body,
    });
  });

  it("resolves one published featured media reference", async () => {
    mockAggregate([publication()]);

    await getPublicNews("example-news");

    expect(resolvePublicMediaImage).toHaveBeenCalledExactlyOnceWith(
      firstId,
      session,
    );

    expect(resolvePublicMediaImages).not.toHaveBeenCalled();
  });

  it("returns null for an unavailable featured image", async () => {
    mockAggregate([publication()]);

    const result = await getPublicNews("example-news");

    expect(result.featuredImage).toBeNull();
  });

  it("supports a publication without a featured media reference", async () => {
    mockAggregate([publication("example-news", null)]);

    const result = await getPublicNews("example-news");

    expect(resolvePublicMediaImage).toHaveBeenCalledExactlyOnceWith(
      undefined,
      session,
    );

    expect(result.featuredImage).toBeNull();
  });

  it("returns not found when no publication exists", async () => {
    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(resolvePublicMediaImage).not.toHaveBeenCalled();
  });

  it("returns not found when multiple publications exist", async () => {
    mockAggregate([publication(), publication()]);

    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(resolvePublicMediaImage).not.toHaveBeenCalled();
  });

  it("rejects a publication with a different requested slug", async () => {
    mockAggregate([publication("different-news")]);

    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(resolvePublicMediaImage).not.toHaveBeenCalled();
  });

  it("uses exact slug matching and a uniqueness limit", async () => {
    const execution = mockAggregate([publication()]);

    await getPublicNews("example-news");

    const aggregate = requireAggregateContext(execution.mock.contexts[0]);

    expect(aggregate.pipeline()).toEqual([
      {
        $match: expect.objectContaining({
          slug: "example-news",
          "publishedSnapshot.slug": "example-news",
        }),
      },
      {
        $limit: 2,
      },
      {
        $project: expectedProjection,
      },
    ]);
  });

  it("forwards the same transaction session to detail queries", async () => {
    mockAggregate([publication()]);

    const sessionSpy = vi.spyOn(mongoose.Aggregate.prototype, "session");

    await getPublicNews("example-news");

    expect(sessionSpy).toHaveBeenCalledExactlyOnceWith(session);

    expect(resolvePublicMediaImage).toHaveBeenCalledExactlyOnceWith(
      firstId,
      session,
    );
  });

  it("uses bounded detail query options", async () => {
    mockAggregate([publication()]);

    const optionSpy = vi.spyOn(mongoose.Aggregate.prototype, "option");

    await getPublicNews("example-news");

    expect(optionSpy).toHaveBeenCalledExactlyOnceWith({
      maxTimeMS: 2000,
      allowDiskUse: false,
    });
  });
});

/* =========================================================
   PUBLICATION VALIDATION
========================================================= */

describe("Public news service publication validation", () => {
  const invalidPublications = [
    { status: "draft" },
    { status: "in_review" },
    { status: "scheduled" },
    { status: "archived" },
    { deletedAt: now },
    { publishedAt: expiresAt },
    { publishedAt: "2026-01-01" },
    { publishedAt: new Date(Number.NaN) },
    { expiresAt: now },
    { expiresAt: publishedAt },
    { expiresAt: null },
    { publishedSnapshot: null },
    { publishedSnapshot: {} },
    { slug: "different-news" },
    {
      publishedSnapshot: {
        ...publication().publishedSnapshot,
        featuredMediaId: "invalid",
      },
    },
  ];

  it.each(invalidPublications)(
    "rejects invalid list publications %#",
    async (patch) => {
      mockAggregate(listResult([publication("example-news", firstId, patch)]));

      await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
        statusCode: 503,
        code: "SERVICE_UNAVAILABLE",
      });

      expect(resolvePublicMediaImages).not.toHaveBeenCalled();
    },
  );

  it.each(invalidPublications)(
    "rejects invalid detail publications %#",
    async (patch) => {
      mockAggregate([publication("example-news", firstId, patch)]);

      await expect(getPublicNews("example-news")).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(resolvePublicMediaImage).not.toHaveBeenCalled();
    },
  );

  it("validates every list publication before resolving media", async () => {
    mockAggregate(
      listResult([
        publication("first-news", firstId),
        publication("second-news", secondId, {
          status: "draft",
        }),
      ]),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    expect(resolvePublicMediaImages).not.toHaveBeenCalled();
  });

  it("accepts publications without expiration dates", async () => {
    const record = publication();

    mockAggregate([
      {
        slug: record.slug,
        status: record.status,
        deletedAt: record.deletedAt,
        publishedAt: record.publishedAt,
        publishedSnapshot: record.publishedSnapshot,
      },
    ]);

    await expect(getPublicNews("example-news")).resolves.toMatchObject({
      slug: "example-news",
    });
  });

  it("accepts a publication at the current time", async () => {
    mockAggregate([
      publication("example-news", firstId, {
        publishedAt: now,
      }),
    ]);

    await expect(getPublicNews("example-news")).resolves.toMatchObject({
      publishedAt: now.toISOString(),
    });
  });
});

/* =========================================================
   PUBLIC RESPONSE ISOLATION
========================================================= */

describe("Public news service response isolation", () => {
  it("returns only approved list fields", async () => {
    mockAggregate(listResult([publication()]));

    const result = await listPublicNews(defaultQuery);

    expect(Object.keys(result.rows[0] ?? {}).sort()).toEqual([
      "featuredImage",
      "publishedAt",
      "slug",
      "summary",
      "title",
    ]);
  });

  it("returns only approved detail fields", async () => {
    mockAggregate([publication()]);

    const result = await getPublicNews("example-news");

    expect(Object.keys(result).sort()).toEqual([
      "body",
      "featuredImage",
      "publishedAt",
      "slug",
      "summary",
      "title",
    ]);
  });

  it("does not expose internal media references in list responses", async () => {
    mockAggregate(listResult([publication()]));

    resolvePublicMediaImages.mockResolvedValue(
      new Map([[firstId, firstImage]]),
    );

    const result = await listPublicNews(defaultQuery);
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain(firstId);
    expect(serialized).not.toContain("featuredMediaId");
    expect(serialized).not.toContain("publishedSnapshot");
  });

  it("does not expose internal media references in detail responses", async () => {
    mockAggregate([publication()]);

    resolvePublicMediaImage.mockResolvedValue(firstImage);

    const result = await getPublicNews("example-news");
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain(firstId);
    expect(serialized).not.toContain("featuredMediaId");
    expect(serialized).not.toContain("publishedSnapshot");
  });

  it("rejects unexpected draft fields in projected list records", async () => {
    mockAggregate(
      listResult([
        publication("example-news", firstId, {
          featuredMediaId: secondId,
          title: "Unpublished draft",
        }),
      ]),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      statusCode: 503,
    });

    expect(resolvePublicMediaImages).not.toHaveBeenCalled();
  });

  it("rejects unexpected draft fields in projected detail records", async () => {
    mockAggregate([
      publication("example-news", firstId, {
        featuredMediaId: secondId,
        title: "Unpublished draft",
      }),
    ]);

    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(resolvePublicMediaImage).not.toHaveBeenCalled();
  });

  it("rejects invalid media data returned to the list serializer", async () => {
    mockAggregate(listResult([publication()]));

    resolvePublicMediaImages.mockResolvedValue(
      new Map([
        [
          firstId,
          {
            ...firstImage,
            url: "https://example.test/image.webp",
          },
        ],
      ]),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("rejects invalid media data returned to the detail serializer", async () => {
    mockAggregate([publication()]);

    resolvePublicMediaImage.mockResolvedValue({
      ...firstImage,
      assetId: "synthetic-internal-asset",
    });

    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("does not mutate publication records", async () => {
    const record = publication();
    const original = structuredClone(record);

    mockAggregate(listResult([record]));

    await listPublicNews(defaultQuery);

    expect(record).toEqual(original);
  });
});

/* =========================================================
   TRANSACTION AND ERROR HANDLING
========================================================= */

describe("Public news service error handling", () => {
  it("normalizes list database failures", async () => {
    vi.spyOn(mongoose.Aggregate.prototype, "exec").mockRejectedValue(
      new Error("Synthetic database failure"),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    expect(resolvePublicMediaImages).not.toHaveBeenCalled();
  });

  it("normalizes detail database failures", async () => {
    vi.spyOn(mongoose.Aggregate.prototype, "exec").mockRejectedValue(
      new Error("Synthetic database failure"),
    );

    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    expect(resolvePublicMediaImage).not.toHaveBeenCalled();
  });

  it("normalizes batch media resolver failures", async () => {
    mockAggregate(listResult([publication()]));

    resolvePublicMediaImages.mockRejectedValue(
      new Error("Synthetic media failure"),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("normalizes single media resolver failures", async () => {
    mockAggregate([publication()]);

    resolvePublicMediaImage.mockRejectedValue(
      new Error("Synthetic media failure"),
    );

    await expect(getPublicNews("example-news")).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("preserves operational batch resolver errors", async () => {
    mockAggregate(listResult([publication()]));

    const error = new AppError("Invalid media configuration.", {
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    resolvePublicMediaImages.mockRejectedValue(error);

    await expect(listPublicNews(defaultQuery)).rejects.toBe(error);
  });

  it("preserves operational single resolver errors", async () => {
    mockAggregate([publication()]);

    const error = new AppError("Invalid media configuration.", {
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    resolvePublicMediaImage.mockRejectedValue(error);

    await expect(getPublicNews("example-news")).rejects.toBe(error);
  });

  it("normalizes transaction startup failures", async () => {
    vi.spyOn(mongoose.connection, "transaction").mockRejectedValue(
      new Error("Synthetic transaction failure"),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });

    expect(resolvePublicMediaImages).not.toHaveBeenCalled();
  });

  it("does not expose internal database error messages", async () => {
    vi.spyOn(mongoose.Aggregate.prototype, "exec").mockRejectedValue(
      new Error("Synthetic internal database details"),
    );

    await expect(listPublicNews(defaultQuery)).rejects.toMatchObject({
      message: "Page operation unavailable.",
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  });
});
