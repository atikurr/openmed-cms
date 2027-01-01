import { describe, expect, it } from "vitest";

import {
  parsePublicMediaImage,
  publicFeaturedImageContract,
  publicMediaImageContract,
} from "../../src/modules/media/media.public.contract.js";

const config = {
  cloudName: "openmed-test",
};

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

describe("Public media image serialization", () => {
  it("returns the allowlisted public image response", () => {
    expect(parsePublicMediaImage(imageFixture, config)).toEqual(expectedImage);
  });

  it.each([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ])("generates the correct extension for %s", (mime, extension) => {
    const result = parsePublicMediaImage(
      {
        ...imageFixture,
        mime,
      },
      config,
    );

    expect(result?.url).toBe(
      "https://res.cloudinary.com/openmed-test/image/upload/v1234567890/openmed/news/example-image." +
        extension,
    );
  });

  it("normalizes absent optional metadata to null", () => {
    const result = parsePublicMediaImage(
      {
        ...imageFixture,
        alt: undefined,
        caption: undefined,
        width: undefined,
        height: undefined,
      },
      config,
    );

    expect(result).toEqual({
      url: expectedImage.url,
      alt: null,
      caption: null,
      width: null,
      height: null,
    });
  });

  it("returns only the approved public fields", () => {
    const result = parsePublicMediaImage(imageFixture, config);

    expect(Object.keys(result ?? {}).sort()).toEqual([
      "alt",
      "caption",
      "height",
      "url",
      "width",
    ]);
  });
});

describe("Public media eligibility", () => {
  const invalidCases = [
    { provider: "unknown" },
    { resourceType: "video" },
    { resourceType: "document" },
    { visibility: "private" },
    { status: "pending" },
    { status: "failed" },
    { deliveryType: "private" },
    { deliveryType: "authenticated" },
    { mime: "image/svg+xml" },
    { mime: "image/gif" },
    { mime: "application/pdf" },
    { publicId: undefined },
    { version: undefined },
    { deliveryType: undefined },
    { publicId: "../example" },
    { publicId: "folder//example" },
    { publicId: "example?query=value" },
    { publicId: "example#fragment" },
    { publicId: "example%2Fimage" },
    { publicId: "https://example.test/image" },
    { version: 0 },
    { version: -1 },
    { version: 1.5 },
    { version: Number.MAX_SAFE_INTEGER + 1 },
    { version: "1234567890" },
    { width: 0 },
    { height: 50001 },
    { width: undefined },
    { height: undefined },
    { alt: "<script>" },
    { caption: "javascript:example" },
  ];

  it.each(invalidCases)("rejects ineligible image projection %#", (patch) => {
    expect(
      parsePublicMediaImage(
        {
          ...imageFixture,
          ...patch,
        },
        config,
      ),
    ).toBeNull();
  });

  it.each([null, undefined, {}, [], "image"])(
    "rejects malformed projection %#",
    (value) => {
      expect(parsePublicMediaImage(value, config)).toBeNull();
    },
  );
});

describe("Public media configuration", () => {
  it("returns null when configuration is unavailable", () => {
    expect(parsePublicMediaImage(imageFixture, null)).toBeNull();
  });

  const invalidCloudNames = [
    "",
    "../example",
    "example/cloud",
    "example.test",
    "example?query=value",
    "example#fragment",
    "example%2Fcloud",
    "https://example.test",
    "example cloud",
    "x".repeat(129),
  ];

  it.each(invalidCloudNames)("rejects invalid cloud name %s", (cloudName) => {
    expect(
      parsePublicMediaImage(imageFixture, {
        cloudName,
      }),
    ).toBeNull();
  });
});

describe("Public media metadata isolation", () => {
  const internalFields = [
    { assetId: "internal-asset-id" },
    { originalName: "internal-image.webp" },
    { uploadedBy: "507f1f77bcf86cd799439011" },
    { secureUrl: "https://example.test/image.webp" },
    { apiKey: "synthetic-key" },
    { apiSecret: "synthetic-secret" },
    { __v: 1 },
  ];

  it.each(internalFields)("rejects unexpected internal fields %#", (patch) => {
    expect(
      parsePublicMediaImage(
        {
          ...imageFixture,
          ...patch,
        },
        config,
      ),
    ).toBeNull();
  });

  it("does not serialize separate delivery metadata fields", () => {
    const result = parsePublicMediaImage(imageFixture, config);

    expect(result).not.toHaveProperty("publicId");
    expect(result).not.toHaveProperty("version");
    expect(result).not.toHaveProperty("deliveryType");
    expect(result).not.toHaveProperty("provider");
    expect(result).not.toHaveProperty("mime");
    expect(result).not.toHaveProperty("visibility");
    expect(result).not.toHaveProperty("status");
  });
});

describe("Public featured image response contract", () => {
  it("accepts a valid public image response", () => {
    expect(publicMediaImageContract.safeParse(expectedImage).success).toBe(
      true,
    );
  });

  it("accepts null as an unavailable featured image", () => {
    expect(publicFeaturedImageContract.safeParse(null).success).toBe(true);
  });

  it("accepts a valid featured image", () => {
    expect(publicFeaturedImageContract.safeParse(expectedImage).success).toBe(
      true,
    );
  });

  const invalidUrls = [
    "http://res.cloudinary.com/openmed-test/image/upload/v1/example.webp",
    "https://example.test/image.webp",
    "https://res.cloudinary.com.example.test/openmed-test/image/upload/v1/example.webp",
    "https://res.cloudinary.com/openmed-test/image/authenticated/v1/example.webp",
    "https://res.cloudinary.com/openmed-test/image/private/v1/example.webp",
    "https://res.cloudinary.com/openmed-test/image/upload/v0/example.webp",
    "https://res.cloudinary.com/openmed-test/image/upload/v1/../example.webp",
    "https://res.cloudinary.com/openmed-test/image/upload/v1/example.svg",
    expectedImage.url + "?token=example",
    expectedImage.url + "#fragment",
  ];

  it.each(invalidUrls)("rejects invalid public delivery URL %#", (url) => {
    expect(
      publicMediaImageContract.safeParse({
        ...expectedImage,
        url,
      }).success,
    ).toBe(false);
  });

  it("rejects incomplete image dimensions", () => {
    expect(
      publicMediaImageContract.safeParse({
        ...expectedImage,
        width: null,
      }).success,
    ).toBe(false);
  });

  it("accepts absent image dimensions as null", () => {
    expect(
      publicMediaImageContract.safeParse({
        ...expectedImage,
        width: null,
        height: null,
      }).success,
    ).toBe(true);
  });

  it("rejects additional response fields", () => {
    expect(
      publicMediaImageContract.safeParse({
        ...expectedImage,
        assetId: "internal-asset-id",
      }).success,
    ).toBe(false);
  });
});
