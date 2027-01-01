import { describe, expect, it } from "vitest";

import { AppError } from "../../src/errors/app.error.js";

import {
  parsePublicNewsInput,
  parsePublishedNews,
  publicNewsDetail,
  publicNewsDetailContract,
  publicNewsDetailQuery,
  publicNewsListItem,
  publicNewsListItemContract,
  publicNewsListQuery,
  publicNewsParams,
  publicNewsSlug,
  type PublicNewsPublication,
} from "../../src/modules/news/news.public.contract.js";

const mediaId = "507f1f77bcf86cd799439011";

const publishedAt = new Date("2026-01-01T00:00:00.000Z");
const now = new Date("2026-01-02T00:00:00.000Z");
const expiresAt = new Date("2026-01-03T00:00:00.000Z");

const snapshotFixture = {
  title: "Example news",
  slug: "example-news",
  summary: "Example news summary",
  body: {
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
  },
  featuredMediaId: mediaId,
};

const publicationFixture = {
  slug: snapshotFixture.slug,
  status: "published",
  deletedAt: null,
  publishedAt,
  expiresAt,
  publishedSnapshot: snapshotFixture,
};

const imageFixture = {
  url: "https://res.cloudinary.com/openmed-test/image/upload/v1234567890/openmed/news/example-image.webp",
  alt: "Example image",
  caption: "Example caption",
  width: 1200,
  height: 630,
};

function validPublication(
  value: unknown = publicationFixture,
): PublicNewsPublication {
  const publication = parsePublishedNews(value, now);

  if (publication === null) {
    throw new Error("Invalid public news test fixture.");
  }

  return publication;
}

/* =========================================================
   PUBLIC NEWS LIST QUERY
========================================================= */

describe("Public news list query", () => {
  it("provides default pagination", () => {
    expect(publicNewsListQuery.parse({})).toEqual({
      page: 1,
      limit: 12,
    });
  });

  it("normalizes pagination and search", () => {
    expect(
      publicNewsListQuery.parse({
        page: "2",
        limit: "10",
        search: "  Medical news  ",
      }),
    ).toEqual({
      page: 2,
      limit: 10,
      search: "Medical news",
    });
  });

  it("accepts minimum pagination values", () => {
    expect(
      publicNewsListQuery.parse({
        page: "1",
        limit: "1",
      }),
    ).toEqual({
      page: 1,
      limit: 1,
    });
  });

  it("accepts maximum pagination values", () => {
    expect(
      publicNewsListQuery.parse({
        page: "1000",
        limit: "24",
      }),
    ).toEqual({
      page: 1000,
      limit: 24,
    });
  });

  it("accepts the maximum search length", () => {
    expect(
      publicNewsListQuery.safeParse({
        search: "x".repeat(100),
      }).success,
    ).toBe(true);
  });

  const invalidQueries = [
    { page: "0" },
    { page: "-1" },
    { page: "1001" },
    { page: "1.5" },
    { page: "01" },
    { page: 1 },
    { page: ["1", "2"] },
    { limit: "0" },
    { limit: "25" },
    { limit: "-1" },
    { limit: "1.5" },
    { limit: "01" },
    { limit: 12 },
    { search: "" },
    { search: "   " },
    { search: "x".repeat(101) },
    { search: "news\u0000example" },
    { search: "news\u200Bexample" },
    { search: ["news"] },
    { status: "draft" },
    { featuredMediaId: mediaId },
    { sort: "createdAt" },
    { includePrivate: "true" },
  ];

  it.each(invalidQueries)("rejects invalid list query %#", (query) => {
    expect(publicNewsListQuery.safeParse(query).success).toBe(false);
  });
});

/* =========================================================
   PUBLIC NEWS DETAIL QUERY
========================================================= */

describe("Public news detail query", () => {
  it("accepts an empty detail query", () => {
    expect(publicNewsDetailQuery.parse({})).toEqual({});
  });

  it.each([
    { page: "1" },
    { search: "example" },
    { preview: "true" },
    { status: "draft" },
    { featuredMediaId: mediaId },
  ])("rejects unexpected detail query %#", (query) => {
    expect(publicNewsDetailQuery.safeParse(query).success).toBe(false);
  });
});

/* =========================================================
   PUBLIC NEWS SLUG AND PARAMETERS
========================================================= */

describe("Public news slug and parameters", () => {
  it("accepts a valid public slug", () => {
    expect(publicNewsSlug.parse("example-news")).toBe("example-news");
  });

  it("accepts valid route parameters", () => {
    expect(
      publicNewsParams.parse({
        slug: "example-news",
      }),
    ).toEqual({
      slug: "example-news",
    });
  });

  it.each([
    "",
    "admin",
    "../",
    "../example",
    "example/news",
    "example?preview=true",
    "example#fragment",
    "https://example.test",
    "<script>",
  ])("rejects invalid public slug %#", (slug) => {
    expect(publicNewsSlug.safeParse(slug).success).toBe(false);
  });

  it("rejects missing route parameters", () => {
    expect(publicNewsParams.safeParse({}).success).toBe(false);
  });

  it("rejects unexpected route parameters", () => {
    expect(
      publicNewsParams.safeParse({
        slug: "example-news",
        id: mediaId,
      }).success,
    ).toBe(false);
  });
});

/* =========================================================
   PUBLIC REQUEST VALIDATION
========================================================= */

describe("Public news request validation", () => {
  it("returns validated request data", () => {
    expect(
      parsePublicNewsInput(publicNewsListQuery, {
        page: "3",
        limit: "6",
      }),
    ).toEqual({
      page: 3,
      limit: 6,
    });
  });

  it("throws an application error for invalid requests", () => {
    expect(() =>
      parsePublicNewsInput(publicNewsListQuery, {
        page: "0",
      }),
    ).toThrow(AppError);
  });

  it("returns the approved validation error", () => {
    expect(() =>
      parsePublicNewsInput(publicNewsDetailQuery, {
        preview: "true",
      }),
    ).toThrow(
      expect.objectContaining({
        message: "Invalid public news request.",
        statusCode: 422,
        code: "VALIDATION_ERROR",
      }),
    );
  });
});

/* =========================================================
   PUBLICATION VALIDATION
========================================================= */

describe("Public news publication validation", () => {
  it("accepts a valid published snapshot", () => {
    const publication = parsePublishedNews(publicationFixture, now);

    expect(publication).toEqual({
      content: snapshotFixture,
      publishedAt: publishedAt.toISOString(),
    });
  });

  it("accepts publication without an expiration date", () => {
    expect(
      parsePublishedNews(
        {
          ...publicationFixture,
          expiresAt: undefined,
        },
        now,
      ),
    ).not.toBeNull();
  });

  it("accepts publication without deletion metadata", () => {
    expect(
      parsePublishedNews(
        {
          ...publicationFixture,
          deletedAt: undefined,
        },
        now,
      ),
    ).not.toBeNull();
  });

  it("accepts publication at the current time", () => {
    expect(
      parsePublishedNews(
        {
          ...publicationFixture,
          publishedAt: now,
        },
        now,
      ),
    ).not.toBeNull();
  });

  it("accepts a snapshot without featured media", () => {
    expect(
      parsePublishedNews(
        {
          ...publicationFixture,
          publishedSnapshot: {
            ...snapshotFixture,
            featuredMediaId: undefined,
          },
        },
        now,
      ),
    ).not.toBeNull();
  });

  it("rejects an invalid current date", () => {
    expect(
      parsePublishedNews(publicationFixture, new Date(Number.NaN)),
    ).toBeNull();
  });

  const invalidPublications = [
    { status: "draft" },
    { status: "in_review" },
    { status: "scheduled" },
    { status: "archived" },
    { status: undefined },
    { deletedAt: now },
    { deletedAt: "invalid" },
    { publishedAt: undefined },
    { publishedAt: publishedAt.toISOString() },
    { publishedAt: new Date(Number.NaN) },
    { publishedAt: new Date(now.getTime() + 1) },
    { expiresAt: now },
    { expiresAt: new Date(now.getTime() - 1) },
    { expiresAt: publishedAt },
    { expiresAt: new Date(publishedAt.getTime() - 1) },
    { expiresAt: new Date(Number.NaN) },
    { expiresAt: expiresAt.toISOString() },
    { expiresAt: null },
    { slug: "different-news" },
    { publishedSnapshot: undefined },
    { publishedSnapshot: null },
    { publishedSnapshot: {} },
    { title: "Unpublished draft title" },
    { createdBy: mediaId },
    { __v: 1 },
  ];

  it.each(invalidPublications)("rejects invalid publication %#", (patch) => {
    expect(
      parsePublishedNews(
        {
          ...publicationFixture,
          ...patch,
        },
        now,
      ),
    ).toBeNull();
  });

  it.each([null, undefined, {}, [], "news"])(
    "rejects malformed publication %#",
    (value) => {
      expect(parsePublishedNews(value, now)).toBeNull();
    },
  );
});

/* =========================================================
   PUBLISHED SNAPSHOT VALIDATION
========================================================= */

describe("Public news snapshot validation", () => {
  const invalidSnapshots = [
    { title: "" },
    { title: "x".repeat(181) },
    { title: "<script>" },
    { slug: "different-news" },
    { slug: "../example" },
    { summary: "" },
    { summary: "x".repeat(601) },
    { body: "<script>" },
    { body: null },
    { featuredMediaId: "invalid" },
    { featuredMediaId: null },
    { featuredMediaId: "507F1F77BCF86CD799439011" },
    { createdBy: mediaId },
    { status: "draft" },
    { assetId: "internal-asset-id" },
    { featuredImage: imageFixture },
  ];

  it.each(invalidSnapshots)(
    "rejects invalid published snapshot %#",
    (patch) => {
      expect(
        parsePublishedNews(
          {
            ...publicationFixture,
            publishedSnapshot: {
              ...snapshotFixture,
              ...patch,
            },
          },
          now,
        ),
      ).toBeNull();
    },
  );
});

/* =========================================================
   PUBLIC NEWS LIST SERIALIZATION
========================================================= */

describe("Public news list serialization", () => {
  it("returns the approved public list response", () => {
    expect(publicNewsListItem(validPublication(), imageFixture)).toEqual({
      title: snapshotFixture.title,
      slug: snapshotFixture.slug,
      summary: snapshotFixture.summary,
      publishedAt: publishedAt.toISOString(),
      featuredImage: imageFixture,
    });
  });

  it("defaults unavailable featured images to null", () => {
    expect(publicNewsListItem(validPublication()).featuredImage).toBeNull();
  });

  it("accepts an explicit null featured image", () => {
    expect(
      publicNewsListItem(validPublication(), null).featuredImage,
    ).toBeNull();
  });

  it("returns only allowlisted list fields", () => {
    const result = publicNewsListItem(validPublication(), imageFixture);

    expect(Object.keys(result).sort()).toEqual([
      "featuredImage",
      "publishedAt",
      "slug",
      "summary",
      "title",
    ]);
  });

  it("does not expose article body or internal media ID", () => {
    const result = publicNewsListItem(validPublication(), imageFixture);

    expect(result).not.toHaveProperty("body");
    expect(result).not.toHaveProperty("featuredMediaId");
    expect(result).not.toHaveProperty("publishedSnapshot");
  });
});

/* =========================================================
   PUBLIC NEWS DETAIL SERIALIZATION
========================================================= */

describe("Public news detail serialization", () => {
  it("returns the approved public detail response", () => {
    expect(publicNewsDetail(validPublication(), imageFixture)).toEqual({
      title: snapshotFixture.title,
      slug: snapshotFixture.slug,
      summary: snapshotFixture.summary,
      body: snapshotFixture.body,
      publishedAt: publishedAt.toISOString(),
      featuredImage: imageFixture,
    });
  });

  it("defaults unavailable featured images to null", () => {
    expect(publicNewsDetail(validPublication()).featuredImage).toBeNull();
  });

  it("accepts an explicit null featured image", () => {
    expect(publicNewsDetail(validPublication(), null).featuredImage).toBeNull();
  });

  it("returns only allowlisted detail fields", () => {
    const result = publicNewsDetail(validPublication(), imageFixture);

    expect(Object.keys(result).sort()).toEqual([
      "body",
      "featuredImage",
      "publishedAt",
      "slug",
      "summary",
      "title",
    ]);
  });

  it("does not expose internal publication metadata", () => {
    const result = publicNewsDetail(validPublication(), imageFixture);

    expect(result).not.toHaveProperty("featuredMediaId");
    expect(result).not.toHaveProperty("publishedSnapshot");
    expect(result).not.toHaveProperty("status");
    expect(result).not.toHaveProperty("deletedAt");
    expect(result).not.toHaveProperty("expiresAt");
    expect(result).not.toHaveProperty("createdBy");
    expect(result).not.toHaveProperty("updatedBy");
    expect(result).not.toHaveProperty("__v");
  });
});

/* =========================================================
   FEATURED IMAGE RESPONSE VALIDATION
========================================================= */

describe("Public news featured image validation", () => {
  const invalidImages = [
    { url: "http://example.test/image.webp" },
    { url: "https://example.test/image.webp" },
    {
      url: "https://res.cloudinary.com/openmed-test/image/private/v1/example.webp",
    },
    {
      url: "https://res.cloudinary.com/openmed-test/image/authenticated/v1/example.webp",
    },
    { url: imageFixture.url + "?token=example" },
    { url: imageFixture.url + "#fragment" },
    { width: 0 },
    { height: 50001 },
    { width: null },
    { alt: "<script>" },
    { caption: "javascript:example" },
    { assetId: "internal-asset-id" },
    { publicId: "internal-public-id" },
    { uploadedBy: mediaId },
    { deliveryType: "upload" },
    { version: 1234567890 },
  ];

  it.each(invalidImages)(
    "rejects invalid list and detail featured image %#",
    (patch) => {
      const featuredImage = {
        ...imageFixture,
        ...patch,
      };

      const list = publicNewsListItem(validPublication());
      const detail = publicNewsDetail(validPublication());

      expect(
        publicNewsListItemContract.safeParse({
          ...list,
          featuredImage,
        }).success,
      ).toBe(false);

      expect(
        publicNewsDetailContract.safeParse({
          ...detail,
          featuredImage,
        }).success,
      ).toBe(false);
    },
  );

  it("accepts nullable image metadata", () => {
    const image = {
      ...imageFixture,
      alt: null,
      caption: null,
      width: null,
      height: null,
    };

    expect(publicNewsListItem(validPublication(), image).featuredImage).toEqual(
      image,
    );

    expect(publicNewsDetail(validPublication(), image).featuredImage).toEqual(
      image,
    );
  });

  it("rejects invalid images during serialization", () => {
    const invalidImage = {
      ...imageFixture,
      url: "https://example.test/image.webp",
    };

    expect(() =>
      publicNewsListItem(validPublication(), invalidImage),
    ).toThrow();

    expect(() => publicNewsDetail(validPublication(), invalidImage)).toThrow();
  });
});

/* =========================================================
   PUBLIC RESPONSE ISOLATION
========================================================= */

describe("Public news response isolation", () => {
  const internalFields = [
    { featuredMediaId: mediaId },
    { createdBy: mediaId },
    { updatedBy: mediaId },
    { assignedTo: mediaId },
    { approvedBy: mediaId },
    { contentVersion: 1 },
    { status: "published" },
    { publishedSnapshot: snapshotFixture },
    { __v: 1 },
  ];

  it.each(internalFields)(
    "rejects unexpected public response fields %#",
    (patch) => {
      const list = publicNewsListItem(validPublication());
      const detail = publicNewsDetail(validPublication());

      expect(
        publicNewsListItemContract.safeParse({
          ...list,
          ...patch,
        }).success,
      ).toBe(false);

      expect(
        publicNewsDetailContract.safeParse({
          ...detail,
          ...patch,
        }).success,
      ).toBe(false);
    },
  );

  it("requires featuredImage in both response contracts", () => {
    const list = publicNewsListItem(validPublication());
    const detail = publicNewsDetail(validPublication());

    expect(
      publicNewsListItemContract.safeParse({
        ...list,
        featuredImage: undefined,
      }).success,
    ).toBe(false);

    expect(
      publicNewsDetailContract.safeParse({
        ...detail,
        featuredImage: undefined,
      }).success,
    ).toBe(false);
  });

  it("rejects invalid publication date responses", () => {
    const list = publicNewsListItem(validPublication());
    const detail = publicNewsDetail(validPublication());

    expect(
      publicNewsListItemContract.safeParse({
        ...list,
        publishedAt: "invalid",
      }).success,
    ).toBe(false);

    expect(
      publicNewsDetailContract.safeParse({
        ...detail,
        publishedAt: "invalid",
      }).success,
    ).toBe(false);
  });

  it("does not expose the internal media ID in serialized JSON", () => {
    const publication = validPublication();

    const list = publicNewsListItem(publication, imageFixture);

    const detail = publicNewsDetail(publication, imageFixture);

    expect(JSON.stringify(list)).not.toContain(mediaId);
    expect(JSON.stringify(detail)).not.toContain(mediaId);
  });

  it("does not modify the validated publication", () => {
    const publication = validPublication();
    const before = structuredClone(publication);

    publicNewsListItem(publication, imageFixture);
    publicNewsDetail(publication, imageFixture);

    expect(publication).toEqual(before);
  });
});
