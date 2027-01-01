import { z } from "zod";

import {
  bounded,
  id,
  normalize,
  persistence,
  position,
  ref,
  structured,
  text,
  unique,
  version,
} from "../shared/persistence.js";

import {
  accessFields,
  accessPersistenceFields,
  accessSchema,
  contentVersionSchema,
  hasValidAccessState,
} from "./access.model.js";

import {
  appearance,
  block,
  path,
  payload,
  publicSlug,
  richText,
  visibility,
} from "./blocks.js";

const title = text(160);

const template = z.enum(["home", "standard", "landing", "listing", "detail"]);

const identity = {
  title,
  slug: publicSlug,
  canonicalPath: path,
  template,
};

const identityFields = {
  title: String,
  slug: normalize,
  canonicalPath: normalize,
  template: String,
};

export const pageInput = z
  .strictObject(identity)
  .refine((page) =>
    page.canonicalPath === "/"
      ? page.template === "home"
      : page.canonicalPath.endsWith("/" + page.slug),
  );

const lifecycle = {
  status: z.enum(["draft", "in_review", "scheduled", "published", "archived"]),
  sortOrder: position,
  createdBy: id,
  updatedBy: id,
  deletedAt: z.date().optional(),
  deletedBy: id.optional(),
  publishedAt: z.date().optional(),
  scheduledAt: z.date().optional(),
};

const publicationFields = {
  status: String,
  sortOrder: Number,
  createdBy: ref("User"),
  updatedBy: ref("User"),
  deletedAt: Date,
  deletedBy: ref("User"),
  publishedAt: Date,
  scheduledAt: Date,
};

function hasValidPublicationState(
  record: z.infer<z.ZodObject<typeof lifecycle>>,
) {
  return (
    Boolean(record.deletedAt) === Boolean(record.deletedBy) &&
    (!record.deletedAt || record.status === "archived") &&
    (record.status === "scheduled") === Boolean(record.scheduledAt) &&
    (record.status !== "published" || Boolean(record.publishedAt))
  );
}

export const pageRecord = z
  .strictObject({
    ...identity,
    ...lifecycle,
    ...accessFields,
    parentId: id.optional(),
    draftVersion: version,
    publishedRevisionId: id.optional(),
    scheduledRevisionId: id.optional(),
  })
  .refine(hasValidPublicationState)
  .refine(hasValidAccessState)
  .refine(
    (page) =>
      pageInput.safeParse({
        title: page.title,
        slug: page.slug,
        canonicalPath: page.canonicalPath,
        template: page.template,
      }).success &&
      Boolean(page.publishedAt) === Boolean(page.publishedRevisionId) &&
      Boolean(page.scheduledAt) === Boolean(page.scheduledRevisionId),
  );

export const Page = persistence(
  "Page",
  "pages",
  pageRecord,
  {
    ...identityFields,
    ...publicationFields,
    ...accessPersistenceFields,
    parentId: ref("Page"),
    draftVersion: Number,
    publishedRevisionId: ref("PageRevision"),
    scheduledRevisionId: ref("PageRevision"),
  },
  {
    indexes: [
      [{ canonicalPath: 1 }, { unique: true }],
      [{ parentId: 1, sortOrder: 1 }],
      [{ status: 1, scheduledAt: 1 }],
    ],
  },
);

export const PageSection = persistence(
  "PageSection",
  "pageSections",
  block.safeExtend({ pageId: id }),
  {
    pageId: ref("Page"),
    blockId: String,
    schemaVersion: Number,
    position: Number,
    enabled: Boolean,
    payload: structured(payload),
    appearance: structured(appearance),
    visibility: structured(visibility),
  },
  {
    indexes: [
      [{ pageId: 1, blockId: 1 }, { unique: true }],
      [{ pageId: 1, position: 1 }],
    ],
  },
);

const blocks = z
  .array(block)
  .max(100)
  .refine(
    (items) =>
      unique(items.map((section) => section.blockId)) &&
      items.every((section, index) => {
        const previousSection = items[index - 1];

        return !previousSection || previousSection.position < section.position;
      }),
  );

export const snapshot = z
  .strictObject({
    page: pageInput,
    blocks,
  })
  .refine((revision) => bounded(revision, 2 * 1024 * 1024));

export type PublishedPage = z.output<typeof snapshot>;

export const PageRevision = persistence(
  "PageRevision",
  "pageRevisions",
  z.strictObject({
    pageId: id,
    revisionNumber: version,
    schemaVersion: z.literal(1),
    snapshot,
    createdBy: id,
    summary: text(500),
  }),
  {
    pageId: ref("Page"),
    revisionNumber: Number,
    schemaVersion: Number,
    snapshot: structured(snapshot, 2 * 1024 * 1024),
    createdBy: ref("User"),
    summary: String,
  },
  {
    frozen: true,
    indexes: [[{ pageId: 1, revisionNumber: 1 }, { unique: true }]],
  },
);

export const details = {
  Service: z.strictObject({
    category: z.enum([
      "medical_device_registration",
      "manufacturer_market_access",
      "bangladesh_desk",
      "regulatory",
      "tender_project",
      "traders_epc",
      "technical_after_sales",
      "healthcare_ai",
      "academy",
    ]),
  }),

  Technology: z.strictObject({
    application: text(500),
  }),

  Program: z.strictObject({
    modules: z.array(title).min(1).max(40),
  }),

  Package: z.strictObject({
    included: z
      .array(
        z.strictObject({
          programId: z.string().regex(/^[a-f0-9]{24}$/),
          key: z.enum(["A", "B", "C", "D"]),
        }),
      )
      .max(40)
      .optional(),
    tier: z.enum(["Starter", "Growth", "Complete"]),
    features: z.array(title).min(1).max(40),
    price: z
      .strictObject({
        minorUnits: z.int().nonnegative(),
        currency: z.string().regex(/^[A-Z]{3}$/),
      })
      .optional(),
  }),

  Post: z.strictObject({
    tags: z.array(publicSlug).max(12).refine(unique),
  }),

  Faq: z.strictObject({
    question: text(300),
  }),

  CaseStudy: z.strictObject({
    challenge: text(1000),
    outcome: text(1000),
  }),

  TrainingProgram: z.strictObject({
    audience: title,
    durationMinutes: z.int().min(1).max(100000).optional(),
  }),
};

const related = z
  .array(z.string().regex(/^[a-f0-9]{24}$/))
  .max(24)
  .refine(unique);

export const resourceInput = z.strictObject({
  title,
  slug: publicSlug,
  summary: text(700),
  body: richText,
  relatedServiceIds: related,
});

export type ResourceView = z.output<typeof resourceInput>;

function businessModel<K extends keyof typeof details>(
  name: K,
  collection: string,
) {
  const snapshotSchema = resourceInput.extend({
    sortOrder: position,
    details: details[name],
  });

  const managed = [
    "Service",
    "Technology",
    "Program",
    "Package",
    "Post",
    "CaseStudy",
    "TrainingProgram",
  ].includes(name);

  const record = resourceInput
    .extend({
      ...lifecycle,
      ...(managed ? accessFields : {}),
      contentVersion: managed
        ? contentVersionSchema.optional()
        : z.never().optional(),
      publishedSnapshot: managed
        ? snapshotSchema.optional()
        : z.never().optional(),
      featuredMediaId: id.optional(),
      details: details[name],
    })
    .refine(hasValidPublicationState)
    .refine((value) => {
      if (!managed) return true;

      const access = accessSchema.safeParse({
        assignedTo: value.assignedTo,
        approvedBy: value.approvedBy,
        approvedAt: value.approvedAt,
        approvedVersion: value.approvedVersion,
        embargoUntil: value.embargoUntil,
      });

      return access.success && hasValidAccessState(access.data);
    });

  return persistence(
    name,
    collection,
    record,
    {
      ...publicationFields,
      ...(managed ? accessPersistenceFields : {}),
      ...(managed ? { contentVersion: Number } : {}),
      ...(managed
        ? { publishedSnapshot: structured(snapshotSchema, 98304) }
        : {}),
      title: String,
      slug: normalize,
      summary: String,
      body: structured(richText),
      relatedServiceIds: structured(related),
      featuredMediaId: ref("Media"),
      details: structured(details[name]),
    },
    {
      indexes: [
        [{ slug: 1 }, { unique: true }],
        [{ status: 1, sortOrder: 1 }],
        [{ status: 1, scheduledAt: 1 }],
      ],
    },
  );
}

export const Service = businessModel("Service", "services");

export const Technology = businessModel("Technology", "technologies");

export const Program = businessModel("Program", "programs");

export const Package = businessModel("Package", "packages");

export const Post = businessModel("Post", "posts");

export const Faq = businessModel("Faq", "faqs");

export const CaseStudy = businessModel("CaseStudy", "caseStudies");

export const TrainingProgram = businessModel(
  "TrainingProgram",
  "trainingPrograms",
);

export const mediaInput = z.strictObject({
  alt: text(250).optional(),
  caption: text(500).optional(),
});

export const publicMedia = mediaInput.extend({
  visibility: z.literal("public"),
  status: z.literal("ready"),
});

export type PublicMedia = z.output<typeof publicMedia>;

export const mediaPublicId = z
  .string()
  .min(1)
  .max(240)
  .regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/);

export const mediaDeliveryVersion = z.int().min(1).max(Number.MAX_SAFE_INTEGER);

export const mediaDeliveryType = z.enum(["upload", "private", "authenticated"]);

export const mediaDeliveryMetadata = z.strictObject({
  publicId: mediaPublicId,
  version: mediaDeliveryVersion,
  deliveryType: mediaDeliveryType,
});

export type MediaDeliveryMetadata = z.output<typeof mediaDeliveryMetadata>;

const dimension = z.int().min(1).max(50000).optional();

const media = mediaInput
  .extend({
    provider: z.literal("cloudinary"),
    assetId: z
      .string()
      .max(240)
      .regex(/^[\w-]+(?:\/[\w-]+)*$/),
    publicId: mediaPublicId.optional(),
    version: mediaDeliveryVersion.optional(),
    deliveryType: mediaDeliveryType.optional(),
    resourceType: z.enum(["image", "video", "document"]),
    mime: z.enum([
      "image/jpeg",
      "image/webp",
      "image/png",
      "video/mp4",
      "application/pdf",
    ]),
    bytes: z.int().min(1).max(1073741824),
    originalName: text(180)
      .refine((filename) => !/[/\\]/.test(filename))
      .optional(),
    width: dimension,
    height: dimension,
    uploadedBy: id,
    visibility: z.enum(["private", "public"]),
    status: z.enum(["pending", "ready", "failed"]),
  })
  .refine(
    (asset) =>
      Boolean(asset.width) === Boolean(asset.height) &&
      asset.mime.startsWith(
        asset.resourceType === "document"
          ? "application/"
          : asset.resourceType + "/",
      ),
  )
  .refine(
    (asset) => {
      const hasDeliveryMetadata =
        asset.publicId !== undefined ||
        asset.version !== undefined ||
        asset.deliveryType !== undefined;

      // Preserve legacy records without delivery metadata.
      if (!hasDeliveryMetadata) {
        return true;
      }

      return mediaDeliveryMetadata.safeParse({
        publicId: asset.publicId,
        version: asset.version,
        deliveryType: asset.deliveryType,
      }).success;
    },
    {
      message: "Incomplete media delivery metadata.",
      path: ["publicId"],
    },
  )
  .refine(
    (asset) =>
      asset.deliveryType === undefined ||
      asset.visibility !== "private" ||
      asset.deliveryType === "authenticated",
    {
      message: "Private media requires authenticated delivery.",
      path: ["deliveryType"],
    },
  )
  .refine(
    (asset) =>
      asset.deliveryType === undefined ||
      asset.visibility !== "public" ||
      asset.deliveryType === "upload",
    {
      message: "Public media requires public delivery.",
      path: ["deliveryType"],
    },
  );

export const Media = persistence(
  "Media",
  "media",
  media,
  {
    provider: String,
    assetId: String,
    publicId: String,
    version: Number,
    deliveryType: String,
    resourceType: String,
    mime: String,
    bytes: Number,
    alt: String,
    caption: String,
    originalName: String,
    width: Number,
    height: Number,
    uploadedBy: ref("User"),
    visibility: { type: String, default: "private" },
    status: String,
  },
  {
    privateFields: [
      "assetId",
      "originalName",
      "publicId",
      "version",
      "deliveryType",
    ],
    indexes: [
      [{ provider: 1, assetId: 1 }, { unique: true }],
      [{ visibility: 1, status: 1, createdAt: -1 }],
    ],
  },
);
