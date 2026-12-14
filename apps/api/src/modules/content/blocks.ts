import { z } from "zod";

import {
  bounded,
  https,
  idText,
  position,
  slug,
  text,
  unique,
} from "../shared/persistence.js";

const reserved = new Set([
  "admin",
  "wp-admin",
  "wp-login",
  "api",
  "auth",
  "login",
  "logout",
  "register",
  "reset-password",
  "forgot-password",
  "account",
  "dashboard",
  "system",
  "assets",
  "static",
  "public",
  "next",
  "webhooks",
  "health",
  "docs",
  "uploads",
  "robots",
  "sitemap",
]);

export const publicSlug = slug.refine((segment) => !reserved.has(segment));

export const path = z
  .string()
  .trim()
  .toLowerCase()
  .max(512)
  .transform((value) =>
    value.length > 1 && !value.endsWith("//")
      ? value.replace(/\/$/, "")
      : value,
  )
  .refine(
    (value) =>
      value === "/" ||
      (value.startsWith("/") &&
        value
          .slice(1)
          .split("/")
          .every((segment) => publicSlug.safeParse(segment).success)),
  );

const link = z.union([path, https]);

const paragraph = z.strictObject({
  type: z.literal("paragraph"),
  content: z
    .array(
      z.strictObject({
        type: z.literal("text"),
        // Keep spaces between formatted runs after checking the same text policy.
        text: z
          .string()
          .max(2000)
          .refine(
            (value) =>
              text(2000).safeParse(value).success &&
              !/[\p{Cc}\p{Cf}]/u.test(value),
          ),
        marks: z
          .array(z.strictObject({ type: z.enum(["bold", "italic", "strike"]) }))
          .max(3)
          .optional(),
      }),
    )
    .min(1)
    .max(20),
});

export const richText = z
  .strictObject({
    type: z.literal("doc"),
    content: z.array(paragraph).min(1).max(60),
  })
  .refine((document) => bounded(document, 48000));

const title = text(160);
const button = z.strictObject({ label: text(80), href: link });
const image = z.strictObject({ mediaId: idText, alt: text(250) });
const list = z.array(idText).min(1).max(24).refine(unique);
const limit = z.int().min(1).max(24);
const pair = z.strictObject({ title, body: text(1000) });
const items = z.array(pair).min(1).max(12);
const size = z.int().min(1).max(128);
const content = <K extends string, S extends z.ZodType>(type: K, value: S) =>
  z.strictObject({ type: z.literal(type), content: value });

const variants = [
  content(
    "hero",
    z.strictObject({
      title,
      subtitle: text(500).optional(),
      mediaId: idText.optional(),
      button: button.optional(),
    }),
  ),
  content("heading", z.strictObject({ title, level: z.int().min(1).max(6) })),
  content("rich_text", richText),
  content("image", image),
  content("video", z.strictObject({ mediaId: idText, title })),
  content("button", button),
  content(
    "world_map",
    z.strictObject({
      countries: z
        .array(z.string().regex(/^[A-Z]{2}$/))
        .min(1)
        .max(200)
        .refine(unique),
    }),
  ),
  content("service_grid", z.strictObject({ serviceIds: list })),
  content("pricing", z.strictObject({ packageIds: list })),
  content("faq", z.strictObject({ faqIds: list })),
  content("forms", z.strictObject({ formId: idText })),
  content("blog_grid", z.strictObject({ limit })),
  content("cta", z.strictObject({ title, button })),
  content("accordion", z.strictObject({ items })),
  content(
    "testimonials",
    z.strictObject({
      items: z
        .array(z.strictObject({ quote: text(800), attribution: title }))
        .min(1)
        .max(12),
    }),
  ),
  content("gallery", z.strictObject({ images: z.array(image).min(1).max(24) })),
  content(
    "statistics",
    z.strictObject({
      items: z
        .array(z.strictObject({ label: title, value: text(40) }))
        .min(1)
        .max(12),
    }),
  ),
  content("divider", z.strictObject({ style: z.enum(["solid", "dashed"]) })),
  content("spacer", z.strictObject({ height: size })),
  content(
    "columns",
    z.strictObject({
      columns: z
        .array(z.strictObject({ title, body: richText }))
        .min(2)
        .max(4),
    }),
  ),
  content("news", z.strictObject({ limit })),
] as const;

export const payload = z.discriminatedUnion("type", variants);
export const blockTypes = variants.map((variant) => variant.shape.type.value);

export const appearance = z.strictObject({
  align: z.enum(["left", "center", "right"]),
  tone: z.enum(["default", "brand", "mint", "lavender"]),
  spacing: z.int().min(0).max(128),
});

export const visibility = z.strictObject({
  mobile: z.boolean(),
  tablet: z.boolean(),
  desktop: z.boolean(),
});

export const block = z
  .strictObject({
    blockId: z.uuidv4(),
    schemaVersion: z.literal(1),
    position,
    enabled: z.boolean(),
    payload,
    appearance,
    visibility,
  })
  .refine((section) => bounded(section, 65536));
export type Block = z.output<typeof block>;
