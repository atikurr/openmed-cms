import { Schema } from "mongoose";
import { z } from "zod";

import {
  https,
  id,
  persistence,
  ref,
  structured,
  text,
} from "../shared/persistence.js";

import { path } from "../content/blocks.js";

export const canonical = https.refine((value) => {
  if (
    !URL.canParse(value) ||
    !/^https:\/\//.test(value) ||
    /[?#%]/.test(value)
  ) {
    return false;
  }
  const url = new URL(value);
  return (
    url.href === value &&
    path.safeParse(url.pathname).success &&
    path.parse(url.pathname) === url.pathname
  );
});

const title = text(100);
const description = text(320);

const structuredData = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("Organization"),
    name: text(150),
    url: canonical,
  }),
  z.strictObject({
    type: z.literal("WebSite"),
    name: text(150),
    url: canonical,
  }),
  z.strictObject({ type: z.literal("Service"), name: title, description }),
  z.strictObject({
    type: z.literal("Article"),
    headline: title,
    published: z.iso.date(),
  }),
  z.strictObject({
    type: z.literal("BreadcrumbList"),
    items: z
      .array(z.strictObject({ label: title, url: canonical }))
      .min(1)
      .max(12),
  }),
  z.strictObject({
    type: z.literal("FAQPage"),
    items: z
      .array(z.strictObject({ question: text(300), answer: text(1200) }))
      .min(1)
      .max(20),
  }),
]);

const sharing = z.strictObject({
  enabled: z.boolean(),
  card: z.enum(["summary", "large_image"]),
});

export const seoInput = z
  .strictObject({
    metaTitle: title.optional(),
    metaDescription: description.optional(),
    canonicalUrl: canonical.optional(),
    index: z.boolean(),
    follow: z.boolean(),
    sitemap: z.boolean(),
    ogTitle: title.optional(),
    ogDescription: description.optional(),
    sharing,
    structuredData: structuredData.optional(),
  })
  .refine((metadata) => metadata.index || !metadata.sitemap);
export type SeoView = z.output<typeof seoInput>;

const seo = seoInput
  .safeExtend({
    resourceType: z.enum([
      "global",
      "page",
      "service",
      "technology",
      "program",
      "package",
      "post",
      "faq",
      "case_study",
      "training_program",
      "news",
    ]),
    resourceId: id.optional(),
    ogImageId: id.optional(),
  })
  .refine(
    (settings) => (settings.resourceType === "global") === !settings.resourceId,
  );

export const SeoSettings = persistence(
  "SeoSettings",
  "seoSettings",
  seo,
  {
    resourceType: String,
    resourceId: Schema.Types.ObjectId,
    ogImageId: ref("Media"),
    metaTitle: String,
    metaDescription: String,
    canonicalUrl: String,
    index: Boolean,
    follow: Boolean,
    sitemap: Boolean,
    ogTitle: String,
    ogDescription: String,
    sharing: structured(sharing),
    structuredData: structured(structuredData),
  },
  { indexes: [[{ resourceType: 1, resourceId: 1 }, { unique: true }]] },
);

export const redirectInput = z
  .strictObject({
    source: path,
    destination: path,
    code: z.literal([301, 302, 307, 308]),
  })
  .refine((redirect) => redirect.source !== redirect.destination);
export type RedirectView = z.output<typeof redirectInput>;

export const Redirect = persistence(
  "Redirect",
  "redirects",
  redirectInput.safeExtend({
    enabled: z.boolean(),
    createdBy: id,
  }),
  {
    source: String,
    destination: String,
    code: Number,
    enabled: { type: Boolean, default: false },
    createdBy: ref("User"),
  },
  { indexes: [[{ source: 1 }, { unique: true }]] },
);
