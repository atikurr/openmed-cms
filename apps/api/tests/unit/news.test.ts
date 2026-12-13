import { Types } from "mongoose";
import { expect, it } from "vitest";
import {
  News,
  Announcement,
  Popup,
  campaignInput,
  tickerOrder,
} from "../../src/modules/news/news.model.js";

const actor = new Types.ObjectId();
const actors = { createdBy: actor, updatedBy: actor };
const startsAt = new Date(1000);
const endsAt = new Date(2000);
const window = { ...actors, startsAt, endsAt, priority: 1 };
const article = {
  ...actors,
  title: "Example",
  slug: " SAMPLE ",
  summary: "Example",
  status: "scheduled",
  scheduledAt: startsAt,
  expiresAt: endsAt,
  body: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Example" }] },
    ],
  },
};
const ticker = {
  ...window,
  headline: "Example",
  displayOrder: 1,
  location: "top",
};
const popup = {
  ...window,
  name: "Sample",
  title: "Example",
  description: "Example",
  accessibleLabel: "Example",
  targets: { mode: "all" },
  appearance: { spacing: 8, align: "left", tone: "mint" },
};
it("normalizes scheduled articles", async () => {
  const doc = new News(article);
  await doc.validate();
  expect(doc.slug).toBe("sample");
  await new News({
    ...article,
    status: "published",
    scheduledAt: undefined,
    publishedAt: startsAt,
  }).validate();
});
it.each([
  { slug: "admin" },
  { slug: "../" },
  { scheduledAt: undefined },
  { status: "bad" },
  { status: "published" },
  { expiresAt: startsAt },
  { deletedBy: actor },
  { body: "<script>" },
])("rejects invalid news %#", async (patch) => {
  await expect(new News({ ...article, ...patch }).validate()).rejects.toThrow();
});
it("orders simultaneous announcements", async () => {
  await new Announcement({ ...ticker, newsId: actor }).validate();
  expect(tickerOrder).toEqual({ priority: -1, displayOrder: 1, _id: 1 });
});
it.each([
  { priority: 101 },
  { headline: "x".repeat(201) },
  { endsAt: startsAt },
  { location: "other" },
  { newsId: actor, destination: "/news" },
  { destination: "javascript:bad" },
])("rejects unsafe ticker %#", async (patch) => {
  await expect(
    new Announcement({ ...ticker, ...patch }).validate(),
  ).rejects.toThrow();
});
it("defaults to a disabled, dismissible, once-per-session entry campaign", async () => {
  const doc = new Popup(popup);
  await doc.validate();
  expect(doc.toObject()).toMatchObject({
    status: "disabled",
    trigger: "entry",
    frequency: "session",
    dismissible: true,
    devices: { desktop: true, mobile: true },
  });
  expect(campaignInput.safeParse({ ...popup, script: "unsafe" }).success).toBe(
    false,
  );
});
it.each([
  { trigger: "script" },
  { frequency: "always" },
  { dismissible: false },
  { endsAt: startsAt },
  { devices: { mobile: false, desktop: false } },
  { targets: { mode: "include", pageIds: [] } },
  { appearance: { ...popup.appearance, css: "bad" } },
  { cta: { label: "Go", destination: "data:unsafe" } },
])("rejects unsafe campaign %#", async (patch) => {
  await expect(new Popup({ ...popup, ...patch }).validate()).rejects.toThrow();
});
it("declares scheduling indexes without deletion", () => {
  expect(News.schema.indexes()).toContainEqual([
    { slug: 1 },
    expect.objectContaining({ unique: true }),
  ]);
  for (const model of [News, Announcement, Popup]) {
    expect(
      model.schema
        .indexes()
        .some(([keys]) => keys.startsAt || keys.scheduledAt),
    ).toBe(true);
    expect(
      model.schema
        .indexes()
        .every(([, opts]) => opts?.expireAfterSeconds === undefined),
    ).toBe(true);
  }
});
