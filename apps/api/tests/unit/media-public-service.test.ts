import mongoose, { Types } from "mongoose";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { Media } from "../../src/modules/content/content.model.js";

import {
  resolvePublicMediaImage,
  resolvePublicMediaImages,
} from "../../src/modules/media/media.public.service.js";

const { find, toArray } = vi.hoisted(() => ({
  find: vi.fn(),
  toArray: vi.fn(),
}));

vi.mock(
  "../../src/modules/content/content.model.js",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../../src/modules/content/content.model.js")
      >();

    return {
      ...original,
      Media: {
        collection: {
          find,
        },
      },
    };
  },
);

const firstId = "507f1f77bcf86cd799439011";
const secondId = "507f1f77bcf86cd799439012";
const unrelatedId = "507f1f77bcf86cd799439013";

const client = new mongoose.mongo.MongoClient(
  "mongodb://127.0.0.1:27017/openmed_test",
);

const session = client.startSession();

afterAll(async () => {
  await session.endSession();
  await client.close();
});

const imageFixture = {
  provider: "cloudinary",
  resourceType: "image",
  visibility: "public",
  status: "ready",
  deliveryType: "upload",
  publicId: "openmed/news/example-image",
  version: 1234567890,
  mime: "image/webp",
  alt: "Example image",
  caption: "Example caption",
  width: 1200,
  height: 630,
};

const expectedImage = {
  url: "https://res.cloudinary.com/openmed-test/image/upload/v1234567890/openmed/news/example-image.webp",
  alt: "Example image",
  caption: "Example caption",
  width: 1200,
  height: 630,
};

function mediaRecord(
  mediaId: string = firstId,
  patch: Record<string, unknown> = {},
) {
  return {
    _id: new Types.ObjectId(mediaId),
    ...imageFixture,
    ...patch,
  };
}

beforeEach(() => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "openmed-test");

  find.mockReset();
  toArray.mockReset();

  find.mockReturnValue({
    toArray,
  });

  toArray.mockResolvedValue([]);
});

describe("Public media resolver input validation", () => {
  it("does not query the database for an empty batch", async () => {
    const result = await resolvePublicMediaImages([], session);

    expect(result.size).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    "",
    "invalid",
    "507F1F77BCF86CD799439011",
    "507f1f77bcf86cd79943901",
    "507f1f77bcf86cd7994390111",
    "../example",
    "$ne",
  ])("ignores invalid media references %#", async (mediaId) => {
    const result = await resolvePublicMediaImages([mediaId], session);

    expect(result.size).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });

  it("queries only valid references in a mixed batch", async () => {
    toArray.mockResolvedValue([mediaRecord()]);

    const result = await resolvePublicMediaImages(
      [undefined, "invalid", firstId],
      session,
    );

    expect(result.size).toBe(1);
    expect(result.get(firstId)).toEqual(expectedImage);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: {
          $in: [new Types.ObjectId(firstId)],
        },
      }),
      expect.objectContaining({
        limit: 1,
      }),
    );
  });

  it("deduplicates repeated media references", async () => {
    toArray.mockResolvedValue([mediaRecord()]);

    const result = await resolvePublicMediaImages(
      [firstId, firstId, firstId],
      session,
    );

    expect(result.size).toBe(1);
    expect(find).toHaveBeenCalledTimes(1);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: {
          $in: [new Types.ObjectId(firstId)],
        },
      }),
      expect.objectContaining({
        limit: 1,
      }),
    );
  });

  it("accepts the maximum batch size", async () => {
    const ids = Array.from({ length: 24 }, (_, index) =>
      (index + 1).toString(16).padStart(24, "0"),
    );

    await resolvePublicMediaImages(ids, session);

    expect(find).toHaveBeenCalledTimes(1);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: {
          $in: ids.map((id) => new Types.ObjectId(id)),
        },
      }),
      expect.objectContaining({
        limit: 24,
      }),
    );
  });

  it("rejects batches larger than the approved limit", async () => {
    const ids = Array.from({ length: 25 }, () => firstId);

    await expect(resolvePublicMediaImages(ids, session)).rejects.toThrow(
      "Public media batch limit exceeded.",
    );

    expect(find).not.toHaveBeenCalled();
  });
});

describe("Public media resolver configuration", () => {
  it("does not query when Cloudinary configuration is absent", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", undefined);

    const result = await resolvePublicMediaImages([firstId], session);

    expect(result.size).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });

  it.each(["", "../example", "example.test", "example/cloud", "example cloud"])(
    "rejects invalid configuration %#",
    async (cloudName) => {
      vi.stubEnv("CLOUDINARY_CLOUD_NAME", cloudName);

      await expect(
        resolvePublicMediaImages([firstId], session),
      ).rejects.toMatchObject({
        statusCode: 503,
        code: "SERVICE_UNAVAILABLE",
      });

      expect(find).not.toHaveBeenCalled();
    },
  );

  it("uses the configured Cloudinary cloud name", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "another-test-cloud");

    toArray.mockResolvedValue([mediaRecord()]);

    const result = await resolvePublicMediaImages([firstId], session);

    expect(result.get(firstId)?.url).toBe(
      "https://res.cloudinary.com/another-test-cloud/image/upload/v1234567890/openmed/news/example-image.webp",
    );
  });
});

describe("Public media resolver database security", () => {
  it("uses the mocked native collection", () => {
    expect(Media.collection.find).toBe(find);
  });

  it("uses an exact eligibility filter and projection", async () => {
    await resolvePublicMediaImages([firstId, secondId], session);

    expect(find).toHaveBeenCalledExactlyOnceWith(
      {
        _id: {
          $in: [new Types.ObjectId(firstId), new Types.ObjectId(secondId)],
        },
        provider: "cloudinary",
        resourceType: "image",
        visibility: "public",
        status: "ready",
        deliveryType: "upload",
      },
      {
        projection: {
          _id: 1,
          provider: 1,
          resourceType: 1,
          visibility: 1,
          status: 1,
          deliveryType: 1,
          publicId: 1,
          version: 1,
          mime: 1,
          alt: 1,
          caption: 1,
          width: 1,
          height: 1,
        },
        session,
        maxTimeMS: 2000,
        limit: 2,
      },
    );

    expect(toArray).toHaveBeenCalledTimes(1);
  });

  it("forwards the existing transaction session", async () => {
    await resolvePublicMediaImages([firstId], session);

    expect(find.mock.calls[0]?.[1]?.session).toBe(session);
  });

  it("resolves multiple images using a single database query", async () => {
    toArray.mockResolvedValue([
      mediaRecord(firstId),
      mediaRecord(secondId, {
        publicId: "openmed/news/second-image",
      }),
    ]);

    const result = await resolvePublicMediaImages([firstId, secondId], session);

    expect(result.size).toBe(2);
    expect(result.get(firstId)).toEqual(expectedImage);

    expect(result.get(secondId)?.url).toBe(
      "https://res.cloudinary.com/openmed-test/image/upload/v1234567890/openmed/news/second-image.webp",
    );

    expect(find).toHaveBeenCalledTimes(1);
    expect(toArray).toHaveBeenCalledTimes(1);
  });

  it("ignores records outside the requested media IDs", async () => {
    toArray.mockResolvedValue([mediaRecord(unrelatedId)]);

    const result = await resolvePublicMediaImages([firstId], session);

    expect(result.size).toBe(0);
  });

  it.each([undefined, null, firstId, 123, {}])(
    "rejects malformed database ObjectIds %#",
    async (_id) => {
      toArray.mockResolvedValue([mediaRecord(firstId, { _id })]);

      const result = await resolvePublicMediaImages([firstId], session);

      expect(result.size).toBe(0);
    },
  );
});

describe("Public media resolver eligibility", () => {
  const invalidRecords = [
    { provider: "unknown" },
    { resourceType: "video" },
    { resourceType: "document" },
    { visibility: "private" },
    { status: "pending" },
    { status: "failed" },
    { deliveryType: "private" },
    { deliveryType: "authenticated" },
    { deliveryType: undefined },
    { publicId: undefined },
    { version: undefined },
    { publicId: "../example" },
    { publicId: "example?token=value" },
    { version: 0 },
    { version: "1234567890" },
    { mime: "image/svg+xml" },
    { mime: "application/pdf" },
    { width: 0 },
    { height: undefined },
    { alt: "<script>" },
    { caption: "javascript:example" },
  ];

  it.each(invalidRecords)(
    "rejects ineligible database records %#",
    async (patch) => {
      toArray.mockResolvedValue([mediaRecord(firstId, patch)]);

      const result = await resolvePublicMediaImages([firstId], session);

      expect(result.size).toBe(0);
    },
  );

  it("preserves valid images when other records are ineligible", async () => {
    toArray.mockResolvedValue([
      mediaRecord(firstId),
      mediaRecord(secondId, {
        visibility: "private",
      }),
    ]);

    const result = await resolvePublicMediaImages([firstId, secondId], session);

    expect(result.size).toBe(1);
    expect(result.get(firstId)).toEqual(expectedImage);
    expect(result.has(secondId)).toBe(false);
  });

  it("returns an empty map when no eligible records exist", async () => {
    const result = await resolvePublicMediaImages([firstId, secondId], session);

    expect(result.size).toBe(0);
  });
});

describe("Public media resolver response isolation", () => {
  it("returns only approved public image fields", async () => {
    toArray.mockResolvedValue([mediaRecord()]);

    const result = await resolvePublicMediaImages([firstId], session);

    expect(result.get(firstId)).toEqual(expectedImage);

    expect(Object.keys(result.get(firstId) ?? {}).sort()).toEqual([
      "alt",
      "caption",
      "height",
      "url",
      "width",
    ]);
  });

  it("does not expose unexpected internal database fields", async () => {
    toArray.mockResolvedValue([
      mediaRecord(firstId, {
        assetId: "synthetic-internal-asset",
        originalName: "internal-image.webp",
        uploadedBy: new Types.ObjectId(unrelatedId),
        secureUrl: "https://example.test/internal.webp",
        apiKey: "synthetic-key",
        apiSecret: "synthetic-secret",
        __v: 1,
      }),
    ]);

    const result = await resolvePublicMediaImages([firstId], session);

    const image = result.get(firstId);

    expect(image).toEqual(expectedImage);

    expect(image).not.toHaveProperty("_id");
    expect(image).not.toHaveProperty("assetId");
    expect(image).not.toHaveProperty("originalName");
    expect(image).not.toHaveProperty("uploadedBy");
    expect(image).not.toHaveProperty("secureUrl");
    expect(image).not.toHaveProperty("apiKey");
    expect(image).not.toHaveProperty("apiSecret");
    expect(image).not.toHaveProperty("publicId");
    expect(image).not.toHaveProperty("version");
    expect(image).not.toHaveProperty("deliveryType");
    expect(image).not.toHaveProperty("__v");
  });

  it("normalizes absent optional image metadata", async () => {
    toArray.mockResolvedValue([
      mediaRecord(firstId, {
        alt: undefined,
        caption: undefined,
        width: undefined,
        height: undefined,
      }),
    ]);

    const result = await resolvePublicMediaImages([firstId], session);

    expect(result.get(firstId)).toEqual({
      url: expectedImage.url,
      alt: null,
      caption: null,
      width: null,
      height: null,
    });
  });
});

describe("Public media resolver error handling", () => {
  it("propagates database query errors", async () => {
    const error = new Error("Synthetic database failure");

    find.mockImplementation(() => {
      throw error;
    });

    await expect(resolvePublicMediaImages([firstId], session)).rejects.toBe(
      error,
    );
  });

  it("propagates database cursor errors", async () => {
    const error = new Error("Synthetic cursor failure");

    toArray.mockRejectedValue(error);

    await expect(resolvePublicMediaImages([firstId], session)).rejects.toBe(
      error,
    );
  });
});

describe("Single public media resolver", () => {
  it("returns null for an absent media reference", async () => {
    await expect(
      resolvePublicMediaImage(undefined, session),
    ).resolves.toBeNull();

    expect(find).not.toHaveBeenCalled();
  });

  it("returns null for an invalid media reference", async () => {
    await expect(
      resolvePublicMediaImage("invalid", session),
    ).resolves.toBeNull();

    expect(find).not.toHaveBeenCalled();
  });

  it("returns null when the media record does not exist", async () => {
    await expect(resolvePublicMediaImage(firstId, session)).resolves.toBeNull();

    expect(find).toHaveBeenCalledTimes(1);
  });

  it("returns null for ineligible media", async () => {
    toArray.mockResolvedValue([
      mediaRecord(firstId, {
        visibility: "private",
      }),
    ]);

    await expect(resolvePublicMediaImage(firstId, session)).resolves.toBeNull();
  });

  it("returns null when configuration is absent", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", undefined);

    await expect(resolvePublicMediaImage(firstId, session)).resolves.toBeNull();

    expect(find).not.toHaveBeenCalled();
  });

  it("returns the approved public image response", async () => {
    toArray.mockResolvedValue([mediaRecord()]);

    await expect(resolvePublicMediaImage(firstId, session)).resolves.toEqual(
      expectedImage,
    );

    expect(find).toHaveBeenCalledTimes(1);
  });

  it("propagates database errors", async () => {
    const error = new Error("Synthetic database failure");

    toArray.mockRejectedValue(error);

    await expect(resolvePublicMediaImage(firstId, session)).rejects.toBe(error);
  });
});
