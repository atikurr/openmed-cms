import { z } from "zod";

import {
  https,
  id,
  idText,
  normalize,
  persistence,
  position,
  ref,
  structured,
  text,
  unique,
} from "../shared/persistence.js";

import { appearance, path, publicSlug, richText } from "../content/blocks.js";

const actors = { createdBy: id, updatedBy: id };
const actorFields = { createdBy: ref("User"), updatedBy: ref("User") };
const link = z.union([path, https]);
const optionalTime = z.date().optional();

export const articleInput = z.strictObject({
  title: text(180),
  slug: publicSlug,
  summary: text(600),
  body: richText,
});
export type ArticleView = z.output<typeof articleInput>;

const article = articleInput
  .extend({
    ...actors,
    featuredMediaId: id.optional(),
    deletedAt: optionalTime,
    deletedBy: id.optional(),
    status: z.enum([
      "draft",
      "in_review",
      "scheduled",
      "published",
      "archived",
    ]),
    scheduledAt: optionalTime,
    publishedAt: optionalTime,
    expiresAt: optionalTime,
  })
  .refine((article) => {
    const hasDeletionMetadata =
      Boolean(article.deletedAt) === Boolean(article.deletedBy);
    if (
      !hasDeletionMetadata ||
      (article.deletedAt && article.status !== "archived")
    ) {
      return false;
    }

    const scheduled = article.status === "scheduled";
    if (scheduled !== Boolean(article.scheduledAt)) return false;

    // An archived article may retain its original publication time.
    const published = article.status === "published";
    if (
      article.status !== "archived" &&
      published !== Boolean(article.publishedAt)
    ) {
      return false;
    }

    if (!article.expiresAt) return true;
    const startsAt = article.publishedAt ?? article.scheduledAt;
    return Boolean(startsAt && startsAt < article.expiresAt);
  });

export const News = persistence(
  "News",
  "news",
  article,
  {
    ...actorFields,
    title: String,
    slug: normalize,
    summary: String,
    body: structured(richText),
    featuredMediaId: ref("Media"),
    deletedAt: Date,
    deletedBy: ref("User"),
    status: String,
    scheduledAt: Date,
    publishedAt: Date,
    expiresAt: Date,
  },
  {
    indexes: [
      [{ slug: 1 }, { unique: true }],
      [{ status: 1, publishedAt: -1 }],
      [{ status: 1, scheduledAt: 1 }],
    ],
  },
);

const windowFields = { priority: Number, startsAt: Date, endsAt: Date };

const schedule = z
  .strictObject({
    priority: z.int().min(0).max(100),
    startsAt: z.date(),
    endsAt: z.date(),
  })
  .refine((schedule) => schedule.startsAt < schedule.endsAt);

export const tickerInput = schedule.safeExtend({
  headline: text(200),
  destination: link.optional(),
  displayOrder: position,
  location: z.literal("top"),
});
export type TickerView = z.output<typeof tickerInput>;
export const tickerOrder = { priority: -1, displayOrder: 1, _id: 1 } as const;

export const Announcement = persistence(
  "Announcement",
  "announcements",
  tickerInput
    .safeExtend({
      ...actors,
      enabled: z.boolean(),
      newsId: id.optional(),
    })
    .refine(
      (announcement) => !(announcement.newsId && announcement.destination),
    ),
  {
    ...actorFields,
    ...windowFields,
    enabled: { type: Boolean, default: false },
    newsId: ref("News"),
    headline: String,
    destination: String,
    displayOrder: Number,
    location: String,
  },
  { indexes: [[{ enabled: 1, location: 1, startsAt: 1, endsAt: 1 }]] },
);

const cta = z.strictObject({ label: text(70), destination: link });
const devices = z
  .strictObject({ mobile: z.boolean(), desktop: z.boolean() })
  .refine((visibility) => visibility.mobile || visibility.desktop);

const targets = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("all") }),
  z.strictObject({
    mode: z.literal("include"),
    pageIds: z.array(idText).min(1).max(100).refine(unique),
  }),
]);

export const campaignInput = z.strictObject({
  name: text(100),
  title: text(160),
  description: text(800),
  accessibleLabel: text(120),
  cta: cta.optional(),
  appearance,
  priority: schedule.shape.priority,
  targets,
  devices: devices.default({ mobile: true, desktop: true }),
  dismissible: z.literal(true).default(true),
  trigger: z.enum(["entry", "exit_intent"]).default("entry"),
  frequency: z.enum(["session", "daily"]).default("session"),
});

export const popupView = campaignInput.omit({
  name: true,
  targets: true,
  priority: true,
});
export type PopupView = z.output<typeof popupView>;

const popup = campaignInput
  .extend({
    ...actors,
    mediaId: id.optional(),
    status: z.enum(["disabled", "scheduled", "active", "archived"]),
    startsAt: optionalTime,
    endsAt: optionalTime,
  })
  .refine(({ startsAt, endsAt, status }) => {
    if (startsAt && endsAt) return startsAt < endsAt;

    return !startsAt && !endsAt && status === "disabled";
  });

export const Popup = persistence(
  "Popup",
  "popups",
  popup,
  {
    ...actorFields,
    ...windowFields,
    mediaId: ref("Media"),
    status: { type: String, default: "disabled" },
    name: String,
    title: String,
    description: String,
    accessibleLabel: String,
    cta: structured(cta),
    appearance: structured(appearance),
    devices: structured(devices),
    targets: structured(targets),
    dismissible: Boolean,
    trigger: String,
    frequency: String,
  },
  { indexes: [[{ status: 1, startsAt: 1, endsAt: 1 }]] },
);
