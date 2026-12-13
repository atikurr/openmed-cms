import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { block, blockTypes, path } from "../../src/modules/content/blocks.js";
import {
  Page,
  PageRevision,
  PageSection,
  pageInput,
  snapshot,
  Media,
  publicMedia,
  Service,
  Technology,
  Program,
  Package,
  Post,
  Faq,
  CaseStudy,
  TrainingProgram,
} from "../../src/modules/content/content.model.js";

const id = new Types.ObjectId();
const key = String(id);

const page = {
  title: "Test",
  slug: " Test ",
  canonicalPath: "/TEST/",
  template: "standard",
};

const actors = { createdBy: id, updatedBy: id, sortOrder: 0, status: "draft" };
const title = "Example";

const body = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: title }] }],
};

const button = { label: title, href: "https://example.test" };
const image = { alt: title, mediaId: key };

const blockExamples = {
  hero: { title },
  heading: { title, level: 2 },
  rich_text: body,
  image,
  video: { title, mediaId: key },
  button,
  world_map: { countries: ["BD"] },
  service_grid: { serviceIds: [key] },
  pricing: { packageIds: [key] },
  faq: { faqIds: [key] },
  forms: { formId: key },
  blog_grid: { limit: 1 },
  cta: { title, button },
  accordion: { items: [{ title, body: title }] },
  testimonials: { items: [{ quote: title, attribution: title }] },
  gallery: { images: [image] },
  statistics: { items: [{ label: title, value: title }] },
  divider: { style: "solid" },
  spacer: { height: 16 },
  columns: {
    columns: [
      { title, body },
      { title, body },
    ],
  },
  news: { limit: 2 },
};

const blockFixture = {
  blockId: "263439b1-bfb5-4ad4-b238-ecc388fc1f50",
  position: 1,
  schemaVersion: 1,
  appearance: { align: "left", tone: "mint", spacing: 16 },
  enabled: true,
  visibility: { mobile: true, desktop: true, tablet: true },
  payload: { type: "hero", content: { title } },
};

describe("Page identity and publication", () => {
  it("normalizes pages and protects publication state", async () => {
    const draftPage = new Page({ ...page, ...actors, draftVersion: 1 });
    await draftPage.validate();
    expect(draftPage.canonicalPath).toBe("/test");
    expect(draftPage.slug).toBe("test");
    expect(path.parse("/")).toBe("/");
    expect(path.parse("/Services/Device/")).toBe("/services/device");
    expect(pageInput.safeParse({ ...page, status: "published" }).success).toBe(
      false,
    );
    for (const patch of [
      { slug: "../" },
      { status: "scheduled" },
      { status: "published" },
      { parentId: "bad" },
    ]) {
      const invalid = new Page({
        ...page,
        ...actors,
        draftVersion: 1,
        ...patch,
      });
      if ("parentId" in patch) {
        expect(invalid.errors).toHaveProperty("parentId");
      }
      await expect(invalid.validate()).rejects.toThrow();
    }
  });

  const reservedOrInvalidPaths = [
    "/admin",
    "/wp-admin/a",
    "/api/v1",
    "/_next/a",
    "/auth",
    "/login",
    "/system",
    "/../x",
    "/foo//",
    "/x%2Fy",
    "/x\\y",
    "/a?b",
    "//remote",
    "/%252e",
    "/a#b",
  ];

  it.each(reservedOrInvalidPaths)("rejects %s", (value) => {
    expect(path.safeParse(value).success).toBe(false);
  });
});

describe("Page builder blocks", () => {
  it("preserves the ordered catalog", () =>
    expect(blockTypes).toEqual(Object.keys(blockExamples)));

  it.each(Object.entries(blockExamples))(
    "accepts %s only with validated content",
    async (type, content) => {
      await new PageSection({
        ...blockFixture,
        pageId: id,
        payload: { type, content },
      }).validate();
      expect(
        block.safeParse({
          ...blockFixture,
          payload: { type, content: { ...content, script: "bad" } },
        }).success,
      ).toBe(false);
    },
  );

  it("rejects unsafe and oversized content", () => {
    for (const payload of [
      { type: "unknown", content: {} },
      { type: "hero", content: { title: "<script>" } },
      { type: "image", content: { ...image, alt: "onload=bad" } },
      { type: "button", content: { ...button, href: "javascript:alert(1)" } },
      { type: "button", content: { ...button, href: "data:text/html,abc" } },
      { type: "columns", content: { columns: Array(5).fill({ title, body }) } },
      { type: "rich_text", content: { type: "doc", content: [body] } },
      { type: "gallery", content: { images: Array(25).fill(image) } },
      { type: "heading", content: { title: "x".repeat(161), level: 1 } },
    ])
      expect(block.safeParse({ ...blockFixture, payload }).success).toBe(false);
    expect(
      block.safeParse({
        ...blockFixture,
        appearance: { ...blockFixture.appearance, tone: "url(x)" },
      }).success,
    ).toBe(false);
  });
});

describe("Revisions, business content and media", () => {
  it("isolates ordered snapshots and prevents resaving revisions", async () => {
    const draft = structuredClone(blockFixture);
    const publishedSnapshot = snapshot.parse({ page, blocks: [draft] });
    draft.payload.content.title = "Changed";
    expect(publishedSnapshot.blocks[0]?.payload.content).toEqual({ title });
    expect(
      snapshot.safeParse({ page, blocks: [blockFixture, blockFixture] })
        .success,
    ).toBe(false);
    const record = {
      pageId: id,
      revisionNumber: 1,
      schemaVersion: 1,
      createdBy: id,
      summary: title,
      snapshot: publishedSnapshot,
    };
    await new PageRevision(record).validate();
    await expect(
      new PageRevision({ ...record, revisionNumber: 0 }).validate(),
    ).rejects.toThrow();
    await expect(
      PageRevision.hydrate({ ...record, _id: id }).save(),
    ).rejects.toThrow(/Restricted/);
  });

  it("checks each business subtype and optional pricing", async () => {
    const fields = {
      ...actors,
      title,
      body,
      summary: title,
      slug: "sample",
      relatedServiceIds: [],
    };
    for (const [Model, details] of [
      [Service, { category: "medical_device_registration" }],
      [Technology, { application: title }],
      [Program, { modules: [title] }],
      [Post, { tags: [] }],
      [Faq, { question: title }],
      [TrainingProgram, { audience: title }],
      [CaseStudy, { challenge: title, outcome: title }],
    ] as const)
      await new Model({ ...fields, details }).validate();
    for (const tier of ["Starter", "Growth", "Complete"]) {
      await new Package({
        ...fields,
        details: { tier, features: [title] },
      }).validate();
    }
    await expect(
      new Package({
        ...fields,
        details: { tier: "other", features: [] },
      }).validate(),
    ).rejects.toThrow();
  });

  it("keeps private media identifiers out of output", async () => {
    const media = {
      provider: "cloudinary",
      assetId: "private/path",
      originalName: "test.png",
      uploadedBy: id,
      status: "ready",
      resourceType: "image",
      bytes: 1200,
      mime: "image/png",
    };
    const mediaRecord = new Media(media);
    await mediaRecord.validate();
    expect(mediaRecord.visibility).toBe("private");
    expect(JSON.stringify(mediaRecord)).not.toContain("private/path");
    expect(mediaRecord.toObject()).not.toHaveProperty("originalName");
    expect(
      publicMedia.safeParse({ status: "ready", visibility: "private" }).success,
    ).toBe(false);
    await expect(
      new Media({ ...media, visibility: "unknown" }).validate(),
    ).rejects.toThrow();
    await expect(Media.find().lean().exec()).rejects.toThrow(/Restricted/);
  });
});

describe("Persistence safeguards", () => {
  it("checks direct nested mutations and rejects unchecked writes", async () => {
    for (const key of [
      "$set",
      "a.b",
      "__proto__",
      "constructor",
      "prototype",
      "onClick",
    ]) {
      const section = new PageSection({
        ...structuredClone(blockFixture),
        pageId: id,
      });
      await section.validate();
      Object.defineProperty(section.payload.content, key, {
        value: "bad",
        enumerable: true,
      });
      await expect(section.validate()).rejects.toThrow();
    }
    await expect(
      PageSection.updateOne({}, { enabled: true }).exec(),
    ).rejects.toThrow(/Restricted/);
    await expect(PageSection.replaceOne({}, {}).exec()).rejects.toThrow(
      /Restricted/,
    );
    await expect(PageSection.bulkWrite([])).rejects.toThrow(/Restricted/);
    await expect(PageSection.insertMany([], { lean: true })).rejects.toThrow(
      /Restricted/,
    );
    await expect(
      new PageSection().save({ validateBeforeSave: false }),
    ).rejects.toThrow(/Restricted/);
  });

  it("declares offline uniqueness constraints", () => {
    for (const [model, fields] of [
      [Page, { canonicalPath: 1 }],
      [PageRevision, { pageId: 1, revisionNumber: 1 }],
      [PageSection, { pageId: 1, blockId: 1 }],
      [Media, { provider: 1, assetId: 1 }],
    ] as const) {
      expect(model.schema.indexes()).toContainEqual([
        fields,
        expect.objectContaining({ unique: true }),
      ]);
      expect(model.schema.options).toMatchObject({
        autoIndex: false,
        autoCreate: false,
      });
    }
    expect(mongoose.connect).not.toHaveBeenCalled();
  });
});
