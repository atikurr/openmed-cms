import mongoose, { Types } from "mongoose";
import { expect, it } from "vitest";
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
it.each([
  { colors: { ...brand.colors, mint: "red" } },
  { radius: -1 },
  { bodySize: 100 },
  { bodyFont: "url(external)" },
  { css: "body{}" },
  { animation: "<script>" },
  { spacing: "calc(1)" },
])("rejects unsafe tokens %#", (patch) =>
  expect(tokens.safeParse({ ...brand, ...patch }).success).toBe(false),
);
it("keeps published versions locked even on status downgrade", async () => {
  const doc = Theme.hydrate({ ...theme, _id: actor });
  const draft = tokens.parse(brand);
  draft.spacing = 12;
  expect(doc.tokens.spacing).toBe(8);
  doc.status = "draft";
  doc.publishedAt = undefined;
  await expect(doc.save()).rejects.toThrow(/Restricted/);
  await expect(
    new Theme({ ...theme, version: 0 }).validate(),
  ).rejects.toThrow();
  await expect(
    new Theme({ ...theme, publishedAt: undefined }).validate(),
  ).rejects.toThrow();
});
it("bounds navigation depth, count and identity", async () => {
  const nested = (n: number) => ({
    ...item,
    itemId: item.itemId.slice(0, -1) + n,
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
it.each([
  { kind: "external", url: "javascript:bad" },
  { kind: "external", url: "bad" },
  { ...item.link, url: "https://example.test" },
  { kind: "page" },
  { kind: "external", url: "https://a:b@example.test" },
])("rejects ambiguous links %#", (link) =>
  expect(menuItems.safeParse([{ ...item, link }]).success).toBe(false),
);
it("exposes only public settings", async () => {
  const data = {
    ...settings,
    activeThemeId: actor,
    updatedBy: actor,
    maintenance: true,
  };
  const doc = new SiteSettings(data);
  await doc.validate();
  expect(publicSettings.parse(data)).toEqual(settings);
  expect(doc.toJSON()).not.toHaveProperty("maintenance");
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
    () => new SiteSettings({ ...data, smtpPassword: "forbidden" }),
  ).toThrow();
});
it("defaults to bottom left without sending messages", async () => {
  const doc = new WhatsAppSettings({ ...whatsapp, updatedBy: actor });
  await doc.validate();
  expect(doc.position).toBe("bottom-left");
});
it.each([
  { number: "012345" },
  { number: undefined },
  { rules: { mode: "include", pageIds: [] } },
  { rules: { mode: "all", pageIds: [] } },
  { message: "x".repeat(501) },
  { popup: true },
  { desktop: false, mobile: false },
])("rejects bad direct links %#", (patch) => {
  expect(whatsappInput.safeParse({ ...whatsapp, ...patch }).success).toBe(
    false,
  );
});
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
