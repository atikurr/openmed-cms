import mongoose, { Types } from "mongoose";
import { expect, it, vi } from "vitest";
import { indexManifest, inspectModels } from "../../src/database/registry.js";
import {
  MigrationHistory,
  planMigrations,
} from "../../src/database/migrations.js";
import {
  permissions,
  planSeeds,
  seedDefinitions,
} from "../../src/database/seeds.js";
import { systemRoles } from "../../src/modules/auth/auth.validation.js";
import {
  Role,
  Permission,
  User,
} from "../../src/modules/auth/identity.model.js";
import { ChatbotSettings } from "../../src/modules/ai/ai.model.js";
import { SeoSettings } from "../../src/modules/seo/seo.model.js";
import {
  Theme,
  WhatsAppSettings,
} from "../../src/modules/appearance/appearance.model.js";
import { Popup } from "../../src/modules/news/news.model.js";

const target = {
  environment: "test",
  database: "openmed_isolated",
  dryRun: true,
};
const def = {
  migrationId: "0001_sample",
  version: 1,
  description: "Synthetic example",
  checksum: "a".repeat(64),
};
const actor = new Types.ObjectId();
const record = {
  ...def,
  database: target.database,
  actorId: actor,
  status: "succeeded",
  startedAt: new Date(1),
  finishedAt: new Date(2),
};
const indexes = indexManifest.flatMap((entry) => entry.indexes);

it("covers every registered schema and authoritative index", () => {
  expect(indexManifest).toHaveLength(41);
  expect(new Set(indexManifest.map((e) => e.collection)).size).toBe(41);
  expect(indexManifest.map((e) => e.modelName).sort()).toEqual(
    mongoose.modelNames().sort(),
  );
  for (const item of indexManifest) {
    const model = mongoose.model(item.modelName);
    expect(model.collection.name).toBe(item.collection);
    expect(model.schema.options).toMatchObject({
      autoCreate: false,
      autoIndex: false,
      bufferCommands: false,
    });
    expect(item.indexes.map((i) => i.keys)).toEqual(
      model.schema.indexes().map(([keys]) => keys),
    );
    expect(item.indexes.length).toBeGreaterThan(0);
    for (const field of Object.values(model.schema.paths)) {
      if (field.instance === "Mixed") {
        expect(field.options.safe).toBeTypeOf("function");
        expect(field.options.validate).toBeTypeOf("function");
        expect(field.options.safe({ $set: 1 })).toBe(false);
        expect(field.options.safe({ x: "x".repeat(2097153) })).toBe(false);
      }
    }
  }
  expect(mongoose.connect).not.toHaveBeenCalled();
});
it("rejects model and collection collisions", () => {
  expect(() => inspectModels([User, User])).toThrow(/registration/);
  expect(() =>
    inspectModels([
      User,
      { modelName: "Other", collection: User.collection, schema: User.schema },
    ]),
  ).toThrow(/registration/);
  expect(() =>
    inspectModels([
      {
        modelName: "Example",
        collection: { name: "example" },
        schema: {
          indexes: () => [
            [{ key: 1 }, {}],
            [{ key: 1 }, {}],
          ],
        },
      },
    ]),
  ).toThrow(/Index conflict/);
});
it("retains all unique keys and limits TTL to session and reset cleanup", () => {
  expect(indexes).toHaveLength(82);
  expect(indexes.filter((i) => i.unique)).toHaveLength(33);
  expect(
    indexes.filter((i) => i.ttl !== undefined).map((i) => [i.name, i.ttl]),
  ).toEqual([
    ["absoluteExpiresAt_1", 0],
    ["expiresAt_1", 0],
  ]);
  expect(indexes.filter((i) => i.partial).map((i) => i.partial)).toEqual([
    { submissionDigest: { $type: "string" } },
  ]);
  for (const [collection, key] of Object.entries({
    users: "email_1",
    roles: "slug_1",
    permissions: "key_1",
    sessions: "tokenHash_1",
    passwordResets: "tokenHash_1",
    pages: "canonicalPath_1",
    migrationHistory: "migrationId_1",
    forms: "slug_1_version_1",
    leads: "reference_1",
    media: "provider_1_assetId_1",
  }))
    expect(
      indexManifest.find((m) => m.collection === collection)?.indexes,
    ).toContainEqual(expect.objectContaining({ name: key, unique: true }));
});
it("plans pending migrations, then skips matching success", async () => {
  await new MigrationHistory(record).validate();
  expect(planMigrations(target, [def], []).steps[0]?.action).toBe("pending");
  expect(planMigrations(target, [def], [record]).steps[0]?.action).toBe("skip");
  expect(() => planMigrations(target, [def, def], [])).toThrow();
  expect(() =>
    planMigrations(target, [def, { ...def, migrationId: "0001_other" }], []),
  ).toThrow();
  expect(() => planMigrations(target, [], [record])).toThrow();
});
it.each([
  { migrationId: "../bad" },
  { version: 2 },
  { checksum: "bad" },
  { command: "bad" },
])("rejects invalid migrations %#", (patch) =>
  expect(() => planMigrations(target, [{ ...def, ...patch }], [])).toThrow(),
);
it.each([
  { checksum: "b".repeat(64) },
  { database: "openmed_cms" },
  { status: "running", finishedAt: undefined },
  { status: "failed", failureCode: "timeout" },
  { finishedAt: new Date(0) },
  { failureCode: "raw" },
])("requires review for history mismatch %#", (patch) => {
  expect(() =>
    planMigrations(target, [def], [{ ...record, ...patch }]),
  ).toThrow();
});
it.each([
  { environment: "production" },
  { environment: "staging" },
  { database: "openmed_cms" },
  { environment: "development" },
  { database: "production" },
  { dryRun: false },
  { dryRun: undefined },
  { uri: "not permitted" },
])("fails closed for unsafe scope %#", (patch) => {
  expect(() => planSeeds({ ...target, ...patch }, [])).toThrow();
  expect(() => planMigrations({ ...target, ...patch }, [], [])).toThrow();
});
it("defines exactly six system roles without implicit grants", async () => {
  const seeds = seedDefinitions();
  const roleSeeds = seeds.filter((d) => d.key.startsWith("roles:"));
  expect(roleSeeds.map((d) => d.defaults.name)).toEqual(
    Object.values(systemRoles),
  );
  expect(new Set(permissions).size).toBe(permissions.length);
  for (const row of roleSeeds) {
    expect(row.defaults.permissionIds).toEqual([]);
    expect(row.dependsOn).toEqual(permissions.map((p) => "permissions:" + p));
    await new Role(row.defaults).validate();
  }
  for (const row of seeds.filter((d) => d.key.startsWith("permissions:")))
    await new Permission(row.defaults).validate();
});
it("omits rejected input details from operator errors", () => {
  expect(() =>
    planSeeds({ ...target, syntheticSecret: "never echo" }, []),
  ).toThrow(/^Invalid offline plan input$/);
  expect(() => planMigrations(target, [], [{ privateField: true }])).toThrow(
    /^Invalid offline plan input$/,
  );
});
it("validates inert defaults with synthetic dependencies only", async () => {
  const defaults = (key: string) =>
    seedDefinitions().find((d) => d.key === key)!.defaults;
  await new ChatbotSettings(defaults("chatbotSettings:site")).validate();
  await new SeoSettings(defaults("seoSettings:global")).validate();
  await new Theme({
    ...defaults("themes:openmed:1"),
    createdBy: actor,
  }).validate();
  await new WhatsAppSettings({
    ...defaults("whatsappSettings:site"),
    updatedBy: actor,
  }).validate();
  const draft = defaults("popups:device-registration");
  expect(draft.status).toBe("disabled");
  await new Popup({
    ...draft,
    createdBy: actor,
    updatedBy: actor,
    title: "Sample",
    description: "Sample",
    accessibleLabel: "Sample",
  }).validate();
});
it("plans deterministic insert-only work, preserves custom values and never writes", () => {
  const insert = vi.spyOn(Permission.collection, "insertOne");
  try {
    const plan = planSeeds(target, ["roles:administrator", "custom:private"]);
    expect(
      planSeeds(target, ["roles:administrator", "custom:private"]),
    ).toEqual(plan);
    expect(
      plan.steps.find((s) => s.key === "roles:administrator")?.action,
    ).toBe("preserve");
    expect(plan.steps.find((s) => s.key === "siteSettings:site")?.action).toBe(
      "deferred",
    );
    expect(
      plan.steps.find((s) => s.key === "chatbotSettings:site")?.action,
    ).toBe("insert-if-absent");
    const keys = plan.steps.map((s) => s.key);
    for (const seed of seedDefinitions()) {
      for (const dep of seed.dependsOn)
        expect(keys.indexOf(dep)).toBeLessThan(keys.indexOf(seed.key));
    }
    expect(
      planSeeds(target, keys).steps.every((s) => s.action === "preserve"),
    ).toBe(true);
    expect(
      JSON.stringify([
        plan,
        seedDefinitions(),
        planMigrations(target, [def], []),
      ]),
    ).not.toMatch(
      /custom:private|password|credential|apiKey|mongodb:|synthetic example|users:/i,
    );
    expect(insert).not.toHaveBeenCalled();
    expect(mongoose.connect).not.toHaveBeenCalled();
    expect(mongoose.connection.readyState).toBe(0);
  } finally {
    insert.mockRestore();
  }
});
