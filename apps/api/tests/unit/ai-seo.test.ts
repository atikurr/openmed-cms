import { Types } from "mongoose";
import { expect, it, vi } from "vitest";
import {
  AiUsage,
  ChatSession,
  ChatbotSettings,
  KnowledgeDocument,
  retrievalFilter,
} from "../../src/modules/ai/ai.model.js";
import {
  Redirect,
  SeoSettings,
  canonical,
  redirectInput,
} from "../../src/modules/seo/seo.model.js";

const id = new Types.ObjectId();
const uuid = "e9f02530-2ab8-4d82-bbe8-08a06657088b";
const settings = {
  languages: ["en", "bn"],
  defaultLanguage: "bn",
  handoff: { enabled: false },
  retrieval: { approvedOnly: true, maxChunks: 4 },
  maxResponseTokens: 500,
  requestsPerMinute: 0,
  dailyTokens: 0,
  monthlyBudgetMinor: 0,
};
const usage = {
  requestId: uuid,
  period: "2026-01-02",
  provider: "synthetic",
  modelId: "example-1",
  inputTokens: 5,
  outputTokens: 4,
  requestCount: 1,
  estimatedCostMinor: 0,
  currency: "USD",
  pricingVersion: 1,
};
const body = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Sample" }] }],
};
const knowledge = {
  documentId: uuid,
  version: 1,
  contentHash: "a".repeat(64),
  language: "en",
  sourceType: "page",
  sourceId: String(id),
  title: "Sample",
  body,
  status: "approved",
  approvedAt: new Date(),
  approvedBy: id,
  processing: "ready",
};
const seo = {
  index: false,
  follow: false,
  sitemap: false,
  resourceType: "global",
  sharing: { enabled: false, card: "summary" },
};

it("defaults to disabled without a provider", async () => {
  const doc = new ChatbotSettings(settings);
  await doc.validate();
  expect(doc.enabled).toBe(false);
  expect(
    () => new ChatbotSettings({ ...settings, apiKey: "invalid" }),
  ).toThrow();
});
it.each([
  { enabled: true },
  { provider: "bad name", modelId: "example" },
  { provider: "example", modelId: "../bad" },
  { defaultLanguage: "fr" },
  { languages: ["en"] },
  { monthlyBudgetMinor: -1 },
  { requestsPerMinute: 1001 },
  { dailyTokens: -2 },
  { retrieval: { approvedOnly: false, maxChunks: 2 } },
])("rejects unsafe configuration %#", async (patch) => {
  await expect(
    new ChatbotSettings({ ...settings, ...patch }).validate(),
  ).rejects.toThrow();
});
it("requires whole minor units and a valid accounting period", async () => {
  await new AiUsage(usage).validate();
  for (const patch of [
    { estimatedCostMinor: 0.2 },
    { estimatedCostMinor: 2 ** 53 },
    { period: "invalid" },
    { currency: "usd" },
    { requestCount: 2 },
  ]) {
    await expect(
      new AiUsage({ ...usage, ...patch }).validate(),
    ).rejects.toThrow();
  }
});
it("requires independent approval, handoff, currency and capacity before activation", async () => {
  const fixture = {
    ...settings,
    enabled: true,
    approvedAt: new Date(),
    approvedBy: id,
    provider: "synthetic",
    modelId: "offline",
    welcome: "Example",
    handoff: { enabled: true, pageId: String(id) },
    currency: "USD",
    dailyTokens: 500,
    monthlyBudgetMinor: 1,
    requestsPerMinute: 1,
  };
  await new ChatbotSettings(fixture).validate();
  for (const patch of [
    { approvedAt: undefined },
    { approvedBy: undefined, approvedAt: undefined },
    { welcome: undefined },
    { handoff: { enabled: false } },
    { currency: undefined },
    { requestsPerMinute: 0 },
    { dailyTokens: 499 },
    { monthlyBudgetMinor: 0 },
  ]) {
    await expect(
      new ChatbotSettings({ ...fixture, ...patch }).validate(),
    ).rejects.toThrow();
  }
});
it("rejects computed private projections before the mocked driver", async () => {
  const driver = vi
    .spyOn(ChatSession.collection, "findOne")
    .mockResolvedValue(null);
  try {
    await ChatSession.findOne().select({ language: 1 }).exec();
    await expect(
      ChatSession.findOne().select({ language: "$sessionDigest" }).exec(),
    ).rejects.toThrow(/Restricted/);
    await expect(ChatSession.findOne().lean().exec()).rejects.toThrow(
      /Restricted/,
    );
    await expect(ChatSession.distinct("sessionDigest").exec()).rejects.toThrow(
      /Restricted/,
    );
    expect(driver).toHaveBeenCalledTimes(1);
  } finally {
    driver.mockRestore();
  }
});
it("locks approved versions", async () => {
  await new KnowledgeDocument(knowledge).validate();
  const doc = KnowledgeDocument.hydrate({ ...knowledge, _id: id });
  await expect(doc.save()).rejects.toThrow(/Restricted/);
  expect(retrievalFilter).toEqual({ status: "approved", processing: "ready" });
});
it.each([
  { version: 0 },
  { approvedBy: undefined },
  { status: "draft" },
  { processing: "pending" },
  { body: { ...body, content: Array(61).fill(body.content[0]) } },
  { contentHash: "bad" },
])("rejects invalid knowledge %#", async (patch) => {
  await expect(
    new KnowledgeDocument({ ...knowledge, ...patch }).validate(),
  ).rejects.toThrow();
});
it("keeps transcripts out and hides the session digest", async () => {
  const session = {
    sessionDigest: "b".repeat(64),
    language: "bn",
    status: "active",
    consent: "granted",
    messageCount: 0,
    inputTokens: 0,
    outputTokens: 0,
    openedAt: new Date(1),
    lastActivityAt: new Date(2),
  };
  const doc = new ChatSession(session);
  await doc.validate();
  expect(doc.toJSON()).not.toHaveProperty("sessionDigest");
  expect(() => new ChatSession({ ...session, transcript: [] })).toThrow();
  await expect(
    new ChatSession({ ...session, consent: "withdrawn" }).validate(),
  ).rejects.toThrow();
  await new ChatSession({
    ...session,
    consent: "withdrawn",
    status: "closed",
  }).validate();
  await new ChatSession({
    ...session,
    consent: "pending",
    status: "pending",
  }).validate();
  await expect(
    new ChatSession({
      ...session,
      consent: "pending",
      status: "pending",
      messageCount: 1,
    }).validate(),
  ).rejects.toThrow();
  await expect(
    new ChatSession({
      ...session,
      expiresAt: session.lastActivityAt,
    }).validate(),
  ).rejects.toThrow();
});
it("accepts explicit structured data only", async () => {
  await new SeoSettings({
    ...seo,
    structuredData: {
      type: "WebSite",
      name: "Example",
      url: "https://example.test/",
    },
  }).validate();
  for (const patch of [
    { metaTitle: "x".repeat(101) },
    { metaDescription: "x".repeat(321) },
    { structuredData: { type: "Rating" } },
    { structuredData: { type: "Service", name: "A", description: "<script>" } },
    { resourceId: id },
    { resourceType: "page" },
    { sitemap: true },
  ]) {
    await expect(
      new SeoSettings({ ...seo, ...patch }).validate(),
    ).rejects.toThrow();
  }
});
it.each([
  "http://example.test/",
  "https://example.test/admin",
  "https://example.test/a?x=1",
  "https://example.test/a/../b",
  "https://example.test/%61",
  "javascript:bad",
])("rejects canonical %s", (value) => {
  expect(canonical.safeParse(value).success).toBe(false);
});
it("normalizes redirects and blocks chains of length one", async () => {
  const redirect = new Redirect({
    source: "/OLD/",
    destination: "/new",
    createdBy: id,
    code: 308,
  });
  await redirect.validate();
  expect(redirect.source).toBe("/old");
  for (const destination of [
    "/OLD/",
    "//host",
    "/admin",
    "/api",
    "/%2f",
    "https://example.test/",
    "javascript:bad",
  ]) {
    expect(
      redirectInput.safeParse({ source: "/old", destination, code: 301 })
        .success,
    ).toBe(false);
  }
});
it("declares global, resource, version and request uniqueness", () => {
  for (const [model, keys] of [
    [SeoSettings, { resourceType: 1, resourceId: 1 }],
    [Redirect, { source: 1 }],
    [ChatbotSettings, { key: 1 }],
    [KnowledgeDocument, { documentId: 1, language: 1, version: 1 }],
    [ChatSession, { sessionDigest: 1 }],
    [AiUsage, { requestId: 1 }],
  ] as const) {
    expect(model.schema.indexes()).toContainEqual([
      keys,
      expect.objectContaining({ unique: true }),
    ]);
  }
});
