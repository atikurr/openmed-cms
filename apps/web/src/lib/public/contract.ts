import { z } from "zod";

const slug = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const mark = z.strictObject({
  type: z.enum(["bold", "italic", "strike"]),
});

const textNode = z.strictObject({
  type: z.literal("text"),
  text: z.string().max(2000),
  marks: z.array(mark).max(3).optional(),
});

export const richText = z.strictObject({
  type: z.literal("doc"),
  content: z
    .array(
      z.strictObject({
        type: z.literal("paragraph"),
        content: z.array(textNode).min(1).max(20),
      }),
    )
    .min(1)
    .max(60),
});

const details = z.union([
  z.strictObject({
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

  z.strictObject({
    application: z.string().max(500),
  }),

  z.strictObject({
    modules: z.array(z.string().max(160)).max(40),
  }),

  z.strictObject({
    tier: z.enum(["Starter", "Growth", "Complete"]),
    features: z.array(z.string().max(160)).max(40),
    price: z
      .strictObject({
        minorUnits: z.int().nonnegative(),
        currency: z.string().regex(/^[A-Z]{3}$/),
      })
      .optional(),
  }),

  z.strictObject({
    tags: z.array(slug).max(12),
  }),

  z.strictObject({
    challenge: z.string().max(1000),
    outcome: z.string().max(1000),
  }),

  z.strictObject({
    audience: z.string().max(160),
    durationMinutes: z.int().positive().max(100000).optional(),
  }),
]);

const reference = z.strictObject({
  slug,
  title: z.string().min(1).max(160),
});

export const publicItem = z.strictObject({
  title: z.string().min(1).max(160),
  slug,
  summary: z.string().max(700),
  details,
  publishedAt: z.iso.datetime(),
});

export const publicDetail = publicItem.extend({
  body: richText,
  relatedServices: z.array(reference).max(24),
  includedPrograms: z
    .array(
      reference.extend({
        key: z.enum(["A", "B", "C", "D"]),
        module: z.string().max(160),
      }),
    )
    .max(40)
    .optional(),
});

export const publicListResponse = z.object({
  success: z.literal(true),
  data: z.array(publicItem).max(24),
  pagination: z.object({
    page: z.int().positive(),
    limit: z.int().positive().max(24),
    total: z.int().nonnegative(),
    totalPages: z.int().nonnegative(),
  }),
});

export const publicDetailResponse = z.object({
  success: z.literal(true),
  data: publicDetail,
});

export type PublicItem = z.infer<typeof publicItem>;

export type PublicDetail = z.infer<typeof publicDetail>;

export type RichText = z.infer<typeof richText>;

export type PublicList = z.infer<typeof publicListResponse>;