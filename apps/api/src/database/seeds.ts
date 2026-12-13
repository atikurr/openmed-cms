import { z } from "zod";

import { unique } from "../modules/shared/persistence.js";

import { permissionKey, systemRoles } from "../modules/auth/auth.validation.js";
import {
  brand,
  siteInput,
  themeInput,
  whatsappInput,
} from "../modules/appearance/appearance.model.js";
import { chatbotInput } from "../modules/ai/ai.model.js";
import { seoInput } from "../modules/seo/seo.model.js";
import { dryTarget, parsePlan } from "./migrations.js";

// Catalog entries convey no grants. An approved Phase 04 matrix is required.
export const permissions = z
  .array(permissionKey)
  .refine(unique)
  .parse([
    "users.read",
    "users.manage",
    "roles.manage",
    "audit.read",
    "pages.read",
    "pages.edit",
    "pages.publish",
    "media.manage",
    "themes.manage",
    "menus.manage",
    "settings.manage",
    "forms.manage",
    "leads.read",
    "leads.assign",
    "leads.update",
    "leads.export",
    "notes.manage",
    "news.publish",
    "campaigns.manage",
    "seo.manage",
    "knowledge.approve",
    "chatbot.manage",
  ]);
type Seed = {
  key: string;
  dependsOn: string[];
  requires: string[];
  defaults: Readonly<Record<string, unknown>>;
};

const catalog: Seed[] = permissions.map((key) => ({
  key: "permissions:" + key,
  dependsOn: [],
  requires: [],
  defaults: { key, isSystem: true },
}));

const roles: Seed[] = Object.entries(systemRoles).map(([slug, name]) => ({
  key: "roles:" + slug,
  dependsOn: catalog.map((permissionSeed) => permissionSeed.key),
  requires: [],
  defaults: { name, slug, isSystem: true, permissionIds: [] },
}));

const theme = "themes:openmed:1";

const definitions: Seed[] = [
  ...catalog,
  ...roles,
  {
    key: theme,
    dependsOn: [],
    requires: ["actor"],
    defaults: {
      ...themeInput.parse({ name: "OpenMed", slug: "openmed", tokens: brand }),
      version: 1,
      status: "draft",
    },
  },
  {
    key: "siteSettings:site",
    dependsOn: [theme],
    requires: ["actor", "publishedThemeId"],
    defaults: {
      ...siteInput.parse({
        name: "OpenMed Solutions",
        social: [],
        locale: "en",
        display: { showHeader: true, showFooter: true, showSearch: false },
      }),
      key: "site",
      maintenance: true,
    },
  },
  ...["header", "mobile", "footer"].map((location) => ({
    key: "menus:" + location + ":1",
    dependsOn: [],
    requires: ["actor", "approvedLinks"],
    defaults: { location, version: 1, status: "draft" },
  })),
  {
    key: "seoSettings:global",
    dependsOn: [],
    requires: [],
    defaults: {
      ...seoInput.parse({
        index: false,
        follow: false,
        sitemap: false,
        sharing: { enabled: false, card: "summary" },
      }),
      resourceType: "global",
    },
  },
  {
    key: "whatsappSettings:site",
    dependsOn: [],
    requires: ["actor"],
    defaults: {
      ...whatsappInput.parse({
        enabled: false,
        rules: { mode: "all" },
        label: "WhatsApp",
        mobile: true,
        desktop: true,
        analytics: false,
      }),
      key: "site",
    },
  },
  {
    key: "chatbotSettings:site",
    dependsOn: [],
    requires: [],
    defaults: {
      ...chatbotInput.parse({
        languages: ["en", "bn"],
        defaultLanguage: "en",
        maxResponseTokens: 512,
        requestsPerMinute: 0,
        dailyTokens: 0,
        monthlyBudgetMinor: 0,
        handoff: { enabled: false },
        retrieval: { approvedOnly: true, maxChunks: 3 },
      }),
      key: "site",
      enabled: false,
    },
  },
  {
    key: "popups:device-registration",
    dependsOn: [],
    requires: ["actor", "approvedCopy", "stableCampaignId"],
    defaults: {
      name: "Medical device registration",
      status: "disabled",
      trigger: "entry",
      frequency: "session",
      dismissible: true,
      devices: { mobile: true, desktop: true },
      targets: { mode: "all" },
      priority: 0,
      appearance: { align: "left", tone: "default", spacing: 8 },
    },
  },
];

export function seedDefinitions(): Seed[] {
  return structuredClone(definitions);
}

function seedAction(exists: boolean, requirements: readonly string[]) {
  if (exists) return "preserve";
  if (requirements.length > 0) return "deferred";
  return "insert-if-absent";
}

/** Compare stable keys only. Never include existing record contents in the plan. */
export function planSeeds(target: unknown, existingKeys: unknown) {
  parsePlan(dryTarget, target);
  const existing = new Set(
    parsePlan(z.array(z.string().min(1).max(160)).max(10000), existingKeys),
  );
  const seen = new Set<string>();
  const steps = definitions.map(({ key, dependsOn, requires }) => {
    if (
      seen.has(key) ||
      dependsOn.some((dependency) => !seen.has(dependency))
    ) {
      throw new Error("Seed order conflict");
    }
    seen.add(key);
    const action = seedAction(existing.has(key), requires);
    return { key, action, requires: [...requires] };
  });
  return { dryRun: true, steps };
}
