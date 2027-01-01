import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import {
  Media,
  mediaDeliveryMetadata,
  mediaDeliveryVersion,
  mediaPublicId,
  publicMedia,
} from "../../src/modules/content/content.model.js";

const mediaFixture = {
  provider: "cloudinary",
  assetId: "synthetic-asset-id",
  originalName: "example.webp",
  uploadedBy: new Types.ObjectId(),
  resourceType: "image",
  mime: "image/webp",
  bytes: 1200,
  width: 1200,
  height: 630,
  alt: "Example image",
  caption: "Example caption",
  visibility: "public",
  status: "ready",
};

const deliveryFixture = {
  publicId: "openmed/news/example-image",
  version: 1234567890,
  deliveryType: "upload",
};

describe("Media delivery metadata", () => {
  it("accepts legacy public media without delivery metadata", async () => {
    const media = new Media(mediaFixture);

    await expect(media.validate()).resolves.toBeUndefined();
  });

  it("accepts legacy private media without delivery metadata", async () => {
    const media = new Media({
      ...mediaFixture,
      visibility: "private",
    });

    await expect(media.validate()).resolves.toBeUndefined();
  });

  it("accepts complete public image delivery metadata", async () => {
    const media = new Media({
      ...mediaFixture,
      ...deliveryFixture,
    });

    await expect(media.validate()).resolves.toBeUndefined();
  });

  it("accepts authenticated private media", async () => {
    const media = new Media({
      ...mediaFixture,
      ...deliveryFixture,
      visibility: "private",
      deliveryType: "authenticated",
    });

    await expect(media.validate()).resolves.toBeUndefined();
  });

  const incompleteMetadataCases = [
    { publicId: undefined },
    { version: undefined },
    { deliveryType: undefined },
  ];

  it.each(incompleteMetadataCases)(
    "rejects incomplete delivery metadata %#",
    async (patch) => {
      const media = new Media({
        ...mediaFixture,
        ...deliveryFixture,
        ...patch,
      });

      await expect(media.validate()).rejects.toThrow();
    },
  );

  it("rejects unknown delivery metadata fields", () => {
    const result = mediaDeliveryMetadata.safeParse({
      ...deliveryFixture,
      secureUrl: "https://example.test/image.webp",
    });

    expect(result.success).toBe(false);
  });
});

describe("Media public identifier validation", () => {
  const validPublicIds = [
    "example",
    "example-image",
    "example_image",
    "openmed/news/example",
    "OpenMed/News/Image-123",
  ];

  it.each(validPublicIds)("accepts public ID %s", (publicId) => {
    expect(mediaPublicId.safeParse(publicId).success).toBe(true);
  });

  const invalidPublicIds = [
    "",
    "../example",
    "folder/../example",
    "/example",
    "example/",
    "folder//example",
    "folder\\example",
    "example?query=value",
    "example#fragment",
    "example%2Fimage",
    "example image",
    "https://example.test/image",
    "x".repeat(241),
  ];

  it.each(invalidPublicIds)("rejects public ID %s", (publicId) => {
    expect(mediaPublicId.safeParse(publicId).success).toBe(false);
  });

  it("rejects an invalid public ID at the model boundary", async () => {
    const media = new Media({
      ...mediaFixture,
      ...deliveryFixture,
      publicId: "../example",
    });

    await expect(media.validate()).rejects.toThrow();
  });
});

describe("Media delivery version validation", () => {
  const validVersions = [1, 1234567890, Number.MAX_SAFE_INTEGER];

  it.each(validVersions)("accepts delivery version %s", (version) => {
    expect(mediaDeliveryVersion.safeParse(version).success).toBe(true);
  });

  const invalidVersions = [
    0,
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    "1234567890",
    null,
  ];

  it.each(invalidVersions)("rejects delivery version %s", (version) => {
    expect(mediaDeliveryVersion.safeParse(version).success).toBe(false);
  });

  it("rejects an invalid delivery version at the model boundary", async () => {
    const media = new Media({
      ...mediaFixture,
      ...deliveryFixture,
      version: 0,
    });

    await expect(media.validate()).rejects.toThrow();
  });
});

describe("Media visibility and delivery restrictions", () => {
  const invalidDeliveryCases = [
    {
      visibility: "private",
      deliveryType: "upload",
    },
    {
      visibility: "private",
      deliveryType: "private",
    },
    {
      visibility: "public",
      deliveryType: "authenticated",
    },
    {
      visibility: "public",
      deliveryType: "private",
    },
    {
      visibility: "public",
      deliveryType: "unknown",
    },
  ];

  it.each(invalidDeliveryCases)(
    "rejects incompatible delivery configuration %#",
    async (patch) => {
      const media = new Media({
        ...mediaFixture,
        ...deliveryFixture,
        ...patch,
      });

      await expect(media.validate()).rejects.toThrow();
    },
  );

  it("rejects public delivery metadata after visibility becomes private", async () => {
    const media = new Media({
      ...mediaFixture,
      ...deliveryFixture,
    });

    await media.validate();

    media.visibility = "private";

    await expect(media.validate()).rejects.toThrow();
  });

  it("rejects private media from the public metadata contract", () => {
    expect(
      publicMedia.safeParse({
        visibility: "private",
        status: "ready",
      }).success,
    ).toBe(false);
  });

  it.each(["pending", "failed"])(
    "rejects %s media from the public metadata contract",
    (status) => {
      expect(
        publicMedia.safeParse({
          visibility: "public",
          status,
        }).success,
      ).toBe(false);
    },
  );
});

describe("Media serialization and persistence safeguards", () => {
  it("hides internal delivery metadata from serialized output", async () => {
    const media = new Media({
      ...mediaFixture,
      ...deliveryFixture,
    });

    await media.validate();

    const object = media.toObject();
    const json = media.toJSON();

    const privateFields = [
      "assetId",
      "originalName",
      "publicId",
      "version",
      "deliveryType",
    ];

    for (const field of privateFields) {
      expect(object).not.toHaveProperty(field);
      expect(json).not.toHaveProperty(field);
    }

    expect(object).toMatchObject({
      alt: mediaFixture.alt,
      caption: mediaFixture.caption,
      width: mediaFixture.width,
      height: mediaFixture.height,
    });

    expect(JSON.stringify(media)).not.toContain(deliveryFixture.publicId);
  });

  it("preserves the existing media indexes", () => {
    expect(Media.schema.indexes()).toContainEqual([
      { provider: 1, assetId: 1 },
      expect.objectContaining({ unique: true }),
    ]);

    expect(Media.schema.indexes()).toContainEqual([
      { visibility: 1, status: 1, createdAt: -1 },
      expect.any(Object),
    ]);
  });

  it("keeps automatic collection and index creation disabled", () => {
    expect(Media.schema.options).toMatchObject({
      autoCreate: false,
      autoIndex: false,
    });
  });

  it("rejects unrestricted lean queries", async () => {
    await expect(Media.find().lean().exec()).rejects.toThrow(/Restricted/);
  });

  it("rejects unchecked media updates", async () => {
    await expect(
      Media.updateOne({}, { visibility: "public" }).exec(),
    ).rejects.toThrow(/Restricted/);
  });

  it("does not connect to a live database", () => {
    expect(mongoose.connect).not.toHaveBeenCalled();
  });
});
