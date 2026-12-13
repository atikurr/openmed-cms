import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import {
  brand,
  tokens,
  Theme,
  Menu,
  menuItems,
  siteInput,
  SiteSettings,
  publicSettings,
  whatsappInput,
  WhatsAppSettings,
} from "../../src/modules/appearance/appearance.model.js";

const actor = new Types.ObjectId();

const published = {
  version: 1,
  status: "published",
  publishedAt: new Date(),
  createdBy: actor,
};

const theme = { ...published, slug: "sample", name: "Example", tokens: brand };

const item = {
  itemId: "5ebb6db9-f865-41e9-b97a-f3859fc919b1",
  label: "Example",
  visible: true,
  position: 0,
  target: "_self",
  link: { kind: "page", pageId: String(actor) },
};

const settings = {
  name: "Example",
  social: [],
  locale: "en",
  display: { showHeader: true, showFooter: true, showSearch: false },
};

const whatsapp = {
  enabled: true,
  label: "Chat",
  rules: { mode: "all" },
  mobile: true,
  desktop: true,
  number: "+12025550123",
};

describe("Theme tokens and versioning", () => {
  it("uses the approved palette and fonts", async () => {
    expect(Object.values(brand.colors).slice(0, 8)).toEqual([
      "#4C2673",
      "#0F9E75",
      "#087354",
      "#F4EEF9",
      "#E6F7F1",
      "#292929",
      "#666666",
      "#FFFFFF",
    ]);
    expect([brand.headingFont, brand.bodyFont]).toEqual(["Poppins", "Inter"]);
    await new Theme(theme).validate();
  });

  const invalidTokenOverrides = [
    { colors: { ...brand.colors, mint: "red" } },
    { radius: -1 },
    { bodySize: 100 },
    { bodyFont: "url(external)" },
    { css: "body{}" },
    { animation: "<script>" },
    { spacing: "calc(1)" },
  ];

  it.each(invalidTokenOverrides)("rejects unsafe tokens %#", (patch) =>
    expect(tokens.safeParse({ ...brand, ...patch }).success).toBe(false),
  );

  it("keeps published versions locked even on status downgrade", async () => {
    const publishedTheme = Theme.hydrate({ ...theme, _id: actor });
    const draft = tokens.parse(brand);
    draft.spacing = 12;
    expect(publishedTheme.tokens.spacing).toBe(8);
    publishedTheme.status = "draft";
    publishedTheme.publishedAt = undefined;
    await expect(publishedTheme.save()).rejects.toThrow(/Restricted/);
    await expect(
      new Theme({ ...theme, version: 0 }).validate(),
    ).rejects.toThrow();
    await expect(
      new Theme({ ...theme, publishedAt: undefined }).validate(),
    ).rejects.toThrow();
  });
});

describe("Navigation", () => {
  it("bounds navigation depth, count and identity", async () => {
    const nested = (suffix: number) => ({
      ...item,
      itemId: item.itemId.slice(0, -1) + suffix,
    });
    const branch = { ...nested(2), children: [nested(3)] };
    const tree = { ...item, children: [branch] };
    const menu = { ...published, location: "mobile", items: [tree] };
    await new Menu(menu).validate();
    await expect(Menu.hydrate({ ...menu, _id: actor }).save()).rejects.toThrow(
      /Restricted/,
    );
    expect(
      menuItems.safeParse([{ ...nested(4), children: [tree] }]).success,
    ).toBe(false);
    expect(menuItems.safeParse([item, { ...item, position: 1 }]).success).toBe(
      false,
    );
    expect(menuItems.safeParse(Array(31).fill(item)).success).toBe(false);
  });

  const invalidLinks = [
    { kind: "external", url: "javascript:bad" },
    { kind: "external", url: "bad" },
    { ...item.link, url: "https://example.test" },
    { kind: "page" },
    { kind: "external", url: "https://a:b@example.test" },
  ];

  it.each(invalidLinks)("rejects ambiguous links %#", (link) =>
    expect(menuItems.safeParse([{ ...item, link }]).success).toBe(false),
  );
});

describe("Public site and WhatsApp settings", () => {
  it("exposes only public settings", async () => {
    const internalSettings = {
      ...settings,
      activeThemeId: actor,
      updatedBy: actor,
      maintenance: true,
    };
    const siteSettings = new SiteSettings(internalSettings);
    await siteSettings.validate();
    expect(publicSettings.parse(internalSettings)).toEqual(settings);
    expect(siteSettings.toJSON()).not.toHaveProperty("maintenance");
    expect(
      siteInput.safeParse({ ...settings, apiKey: "forbidden" }).success,
    ).toBe(false);
    expect(
      siteInput.safeParse({
        ...settings,
        social: [{ platform: "facebook", url: "https://example.test" }],
      }).success,
    ).toBe(false);
    expect(
      () =>
        new SiteSettings({ ...internalSettings, smtpPassword: "forbidden" }),
    ).toThrow();
  });

  it("defaults to bottom left without sending messages", async () => {
    const whatsappSettings = new WhatsAppSettings({
      ...whatsapp,
      updatedBy: actor,
    });
    await whatsappSettings.validate();
    expect(whatsappSettings.position).toBe("bottom-left");
  });

  const invalidWhatsAppSettings = [
    { number: "012345" },
    { number: undefined },
    { rules: { mode: "include", pageIds: [] } },
    { rules: { mode: "all", pageIds: [] } },
    { message: "x".repeat(501) },
    { popup: true },
    { desktop: false, mobile: false },
  ];

  it.each(invalidWhatsAppSettings)("rejects bad direct links %#", (patch) => {
    expect(whatsappInput.safeParse({ ...whatsapp, ...patch }).success).toBe(
      false,
    );
  });
});

describe("Index declarations", () => {
  it("declares unique versions and singleton keys offline", () => {
    for (const [model, fields] of [
      [Theme, { slug: 1, version: 1 }],
      [Menu, { location: 1, version: 1 }],
      [SiteSettings, { key: 1 }],
      [WhatsAppSettings, { key: 1 }],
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
