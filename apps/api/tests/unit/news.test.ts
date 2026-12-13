import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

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
const displayWindow = { ...actors, startsAt, endsAt, priority: 1 };

const articleFixture = {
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

const announcementFixture = {
  ...displayWindow,
  headline: "Example",
  displayOrder: 1,
  location: "top",
};

const campaignFixture = {
  ...displayWindow,
  name: "Sample",
  title: "Example",
  description: "Example",
  accessibleLabel: "Example",
  targets: { mode: "all" },
  appearance: { spacing: 8, align: "left", tone: "mint" },
};

describe("News publication", () => {
  it("normalizes scheduled articles", async () => {
    const scheduledArticle = new News(articleFixture);
    await scheduledArticle.validate();
    expect(scheduledArticle.slug).toBe("sample");
    await new News({
      ...articleFixture,
      status: "published",
      scheduledAt: undefined,
      publishedAt: startsAt,
    }).validate();
  });

  const invalidArticleCases = [
    { slug: "admin" },
    { slug: "../" },
    { scheduledAt: undefined },
    { status: "bad" },
    { status: "published" },
    { expiresAt: startsAt },
    { deletedBy: actor },
    { body: "<script>" },
  ];

  it.each(invalidArticleCases)("rejects invalid article %#", async (patch) => {
    const invalidArticle = new News({
      ...articleFixture,
      ...patch,
    });

    await expect(invalidArticle.validate()).rejects.toThrow();
  });
});

describe("Breaking news ticker", () => {
  it("declares priority, display order and ID as the ticker sort order", async () => {
    await new Announcement({
      ...announcementFixture,
      newsId: actor,
    }).validate();
    expect(tickerOrder).toEqual({ priority: -1, displayOrder: 1, _id: 1 });
  });

  const invalidAnnouncementCases = [
    { priority: 101 },
    { headline: "x".repeat(201) },
    { endsAt: startsAt },
    { location: "other" },
    { newsId: actor, destination: "/news" },
    { destination: "javascript:bad" },
  ];

  it.each(invalidAnnouncementCases)(
    "rejects invalid announcement %#",
    async (patch) => {
      const invalidAnnouncement = new Announcement({
        ...announcementFixture,
        ...patch,
      });

      await expect(invalidAnnouncement.validate()).rejects.toThrow();
    },
  );
});

describe("Promotional campaigns", () => {
  it("defaults to a disabled, dismissible, once-per-session entry campaign", async () => {
    const campaign = new Popup(campaignFixture);
    await campaign.validate();
    expect(campaign.toObject()).toMatchObject({
      status: "disabled",
      trigger: "entry",
      frequency: "session",
      dismissible: true,
      devices: { desktop: true, mobile: true },
    });
    expect(
      campaignInput.safeParse({ ...campaignFixture, script: "unsafe" }).success,
    ).toBe(false);
  });

  const invalidCampaignCases = [
    { trigger: "script" },
    { frequency: "always" },
    { dismissible: false },
    { endsAt: startsAt },
    { devices: { mobile: false, desktop: false } },
    { targets: { mode: "include", pageIds: [] } },
    { appearance: { ...campaignFixture.appearance, css: "bad" } },
    { cta: { label: "Go", destination: "data:unsafe" } },
  ];

  it.each(invalidCampaignCases)("rejects unsafe campaign %#", async (patch) => {
    const invalidPopup = new Popup({
      ...campaignFixture,
      ...patch,
    });

    await expect(invalidPopup.validate()).rejects.toThrow();
  });
});

describe("Scheduling indexes", () => {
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
});
