import { z } from "zod";

import {
  bounded,
  https,
  id,
  idText,
  normalize,
  persistence,
  position,
  ref,
  slug,
  structured,
  text,
  unique,
  version,
} from "../shared/persistence.js";

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const font = z.enum(["Poppins", "Inter"]);
const px = (min: number, max: number) => z.int().min(min).max(max);

const colors = z.strictObject({
  primary: color,
  green: color,
  darkGreen: color,
  lavender: color,
  mint: color,
  text: color,
  secondaryText: color,
  white: color,
  background: color,
});

export const tokens = z.strictObject({
  colors,
  headingFont: font,
  bodyFont: font,
  headingWeight: z.literal([500, 600, 700, 800]),
  bodyWeight: z.literal([400, 500, 600]),
  bodySize: px(14, 24),
  headingSize: px(20, 96),
  spacing: px(2, 32),
  container: px(960, 1920),
  radius: px(0, 48),
  button: z.enum(["solid", "outline"]),
  card: z.enum(["flat", "bordered", "shadow"]),
  header: z.enum(["inline", "centered"]),
  footer: z.enum(["columns", "compact"]),
  animation: z.enum(["none", "fade", "slide"]),
  worldMap: z.strictObject({
    land: color,
    marker: color,
    showLabels: z.boolean(),
  }),
  responsive: z.strictObject({
    mobile: px(320, 767),
    tablet: px(768, 1199),
    gutter: px(8, 48),
  }),
});

export const brand = tokens.parse({
  colors: {
    primary: "#4C2673",
    green: "#0F9E75",
    darkGreen: "#087354",
    lavender: "#F4EEF9",
    mint: "#E6F7F1",
    text: "#292929",
    secondaryText: "#666666",
    white: "#FFFFFF",
    background: "#FFFFFF",
  },
  headingFont: "Poppins",
  bodyFont: "Inter",
  headingWeight: 700,
  bodyWeight: 400,
  bodySize: 16,
  headingSize: 40,
  spacing: 8,
  container: 1200,
  radius: 8,
  button: "solid",
  card: "bordered",
  header: "inline",
  footer: "columns",
  animation: "none",
  worldMap: { land: "#F4EEF9", marker: "#087354", showLabels: true },
  responsive: { mobile: 640, tablet: 1024, gutter: 16 },
});

const publication = z
  .strictObject({
    version,
    createdBy: id,
    status: z.enum(["draft", "published"]),
    publishedAt: z.date().optional(),
  })
  .refine(
    (publication) =>
      (publication.status === "published") === Boolean(publication.publishedAt),
  );

const publicationFields = {
  version: Number,
  createdBy: ref("User"),
  status: String,
  publishedAt: Date,
};

export const themeInput = z.strictObject({ name: text(100), slug, tokens });
export type ThemeView = z.output<typeof tokens>;

export const Theme = persistence(
  "Theme",
  "themes",
  publication.safeExtend(themeInput.shape),
  {
    ...publicationFields,
    name: String,
    slug: normalize,
    tokens: structured(tokens),
  },
  {
    frozen: "published",
    indexes: [[{ slug: 1, version: 1 }, { unique: true }]],
  },
);

const item = z.strictObject({
  itemId: z.uuidv4(),
  label: text(100),
  position,
  visible: z.boolean(),
  target: z.enum(["_self", "_blank"]),
  link: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("page"), pageId: idText }),
    z.strictObject({ kind: z.literal("external"), url: https }),
  ]),
});

const leaf = item.extend({ children: z.never().optional() });
const child = item.extend({ children: z.array(leaf).max(12).optional() });
const root = item.extend({ children: z.array(child).max(12).optional() });

export const menuItems = z
  .array(root)
  .min(1)
  .max(30)
  .refine((items) => {
    const ids: string[] = [];
    function scan(
      nodes: {
        itemId: string;
        position: number;
        children?: z.infer<typeof child>[];
      }[],
    ): boolean {
      return (
        unique(nodes.map((menuItem) => menuItem.position)) &&
        nodes.every((menuItem) => {
          ids.push(menuItem.itemId);
          return !menuItem.children || scan(menuItem.children);
        })
      );
    }
    return (
      scan(items) && ids.length <= 100 && unique(ids) && bounded(items, 65536)
    );
  });

export const menuInput = z.strictObject({
  location: z.enum(["header", "mobile", "footer"]),
  items: menuItems,
});
export type MenuView = z.output<typeof menuInput>;

export const Menu = persistence(
  "Menu",
  "menus",
  publication.safeExtend(menuInput.shape),
  {
    ...publicationFields,
    location: String,
    items: structured(menuItems),
  },
  {
    frozen: "published",
    indexes: [
      [{ location: 1, version: 1 }, { unique: true }],
      [{ location: 1, status: 1, version: -1 }],
    ],
  },
);

const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);

const social = z
  .strictObject({
    platform: z.enum(["linkedin", "facebook", "youtube", "instagram"]),
    url: https,
  })
  .refine((socialLink) => {
    if (!URL.canParse(socialLink.url)) return false;
    const host = new URL(socialLink.url).hostname;
    return (
      host === socialLink.platform + ".com" ||
      host.endsWith("." + socialLink.platform + ".com")
    );
  });

const socials = z
  .array(social)
  .max(4)
  .refine((links) => unique(links.map((socialLink) => socialLink.platform)));

const display = z.strictObject({
  showHeader: z.boolean(),
  showFooter: z.boolean(),
  showSearch: z.boolean(),
});

export const siteInput = z.strictObject({
  name: text(120),
  tagline: text(240).optional(),
  email: z.email().max(254).optional(),
  phone: phone.optional(),
  address: text(400).optional(),
  social: socials,
  locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/),
  display,
});

export const publicSettings = z.object(siteInput.shape);
export type PublicSettings = z.output<typeof publicSettings>;
const singleton = { key: z.literal("site") };
const singletonKey = { type: String, immutable: true, default: "site" };

export const SiteSettings = persistence(
  "SiteSettings",
  "siteSettings",
  siteInput.extend({
    ...singleton,
    logoId: id.optional(),
    faviconId: id.optional(),
    activeThemeId: id,
    maintenance: z.boolean(),
    updatedBy: id,
  }),
  {
    key: singletonKey,
    logoId: ref("Media"),
    faviconId: ref("Media"),
    activeThemeId: ref("Theme"),
    maintenance: Boolean,
    updatedBy: ref("User"),
    name: String,
    tagline: String,
    email: String,
    phone: String,
    address: String,
    social: structured(socials),
    locale: String,
    display: structured(display),
  },
  {
    privateFields: ["maintenance", "updatedBy"],
    indexes: [[{ key: 1 }, { unique: true }]],
  },
);

const rules = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("all") }),
  z.strictObject({
    mode: z.enum(["include", "exclude"]),
    pageIds: z.array(idText).min(1).max(100).refine(unique),
  }),
]);

export const whatsappInput = z
  .strictObject({
    enabled: z.boolean(),
    number: phone.optional(),
    message: text(500).optional(),
    position: z.enum(["bottom-left", "bottom-right"]).default("bottom-left"),
    rules,
    mobile: z.boolean(),
    desktop: z.boolean(),
    label: text(100),
    analytics: z.boolean().optional(),
  })
  .refine(
    (settings) =>
      !settings.enabled ||
      Boolean(settings.number && (settings.mobile || settings.desktop)),
  );
export type WhatsAppView = z.output<typeof whatsappInput>;

export const WhatsAppSettings = persistence(
  "WhatsAppSettings",
  "whatsappSettings",
  whatsappInput.safeExtend({ ...singleton, updatedBy: id }),
  {
    key: singletonKey,
    updatedBy: ref("User"),
    enabled: Boolean,
    number: String,
    message: String,
    position: { type: String, default: "bottom-left" },
    rules: structured(rules),
    mobile: Boolean,
    desktop: Boolean,
    label: String,
    analytics: Boolean,
  },
  { indexes: [[{ key: 1 }, { unique: true }]] },
);
