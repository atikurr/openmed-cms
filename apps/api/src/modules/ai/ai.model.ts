import { z } from "zod";
import {
  id,
  idText,
  persistence,
  ref,
  structured,
  text,
  unique,
  version,
} from "../shared/persistence.js";
import { richText } from "../content/blocks.js";

const language = z.enum(["en", "bn"]);
const languages = z.array(language).min(1).max(2).refine(unique);
const provider = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const modelId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/);
const count = z.int().nonnegative();
const currency = z.string().regex(/^[A-Z]{3}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const handoff = z.discriminatedUnion("enabled", [
  z.strictObject({ enabled: z.literal(false) }),
  z.strictObject({ enabled: z.literal(true), pageId: idText }),
]);
const retrieval = z.strictObject({
  approvedOnly: z.literal(true),
  maxChunks: z.int().min(1).max(20),
});
export const chatView = z.object({
  languages,
  defaultLanguage: language,
  welcome: text(400).optional(),
  handoff,
});
export type ChatView = z.output<typeof chatView>;
export const chatbotInput = z
  .strictObject({
    ...chatView.shape,
    provider: provider.optional(),
    modelId: modelId.optional(),
    retrieval,
    maxResponseTokens: z.int().min(1).max(32768),
    requestsPerMinute: z.int().min(0).max(1000),
    dailyTokens: count,
    monthlyBudgetMinor: count,
    currency: currency.optional(),
  })
  .refine(
    (v) =>
      v.languages.includes(v.defaultLanguage) &&
      Boolean(v.provider) === Boolean(v.modelId) &&
      (!v.monthlyBudgetMinor || Boolean(v.currency)),
  );
const settings = chatbotInput
  .safeExtend({
    key: z.literal("site"),
    enabled: z.boolean(),
    approvedBy: id.optional(),
    approvedAt: z.date().optional(),
  })
  .refine(
    (v) =>
      Boolean(v.approvedBy) === Boolean(v.approvedAt) &&
      (!v.enabled ||
        Boolean(
          v.provider &&
          v.approvedAt &&
          v.welcome &&
          v.handoff.enabled &&
          v.monthlyBudgetMinor &&
          v.requestsPerMinute &&
          v.dailyTokens >= v.maxResponseTokens,
        )),
  );
export const ChatbotSettings = persistence(
  "ChatbotSettings",
  "chatbotSettings",
  settings,
  {
    key: { type: String, immutable: true, default: "site" },
    enabled: { type: Boolean, default: false },
    approvedBy: ref("User"),
    approvedAt: Date,
    provider: String,
    modelId: String,
    welcome: String,
    languages: structured(languages),
    defaultLanguage: String,
    handoff: structured(handoff),
    retrieval: structured(retrieval),
    maxResponseTokens: Number,
    requestsPerMinute: Number,
    dailyTokens: Number,
    monthlyBudgetMinor: Number,
    currency: String,
  },
  { indexes: [[{ key: 1 }, { unique: true }]] },
);

export const knowledgeInput = z.strictObject({
  title: text(180),
  language,
  sourceType: z.enum(["page", "service", "media", "editorial"]),
  sourceId: idText,
  body: richText,
});
const knowledge = knowledgeInput
  .extend({
    documentId: z.uuidv4(),
    version,
    contentHash: digest,
    status: z.enum(["draft", "approved", "rejected"]),
    approvedBy: id.optional(),
    approvedAt: z.date().optional(),
    processing: z.enum(["pending", "ready", "failed"]),
  })
  .refine(
    (v) =>
      (v.status === "approved") === Boolean(v.approvedAt) &&
      Boolean(v.approvedBy) === Boolean(v.approvedAt) &&
      (v.status !== "approved" || v.processing === "ready"),
  );
export const retrievalFilter = {
  status: "approved",
  processing: "ready",
} as const;
export const KnowledgeDocument = persistence(
  "KnowledgeDocument",
  "knowledgeDocuments",
  knowledge,
  {
    title: String,
    language: String,
    sourceType: String,
    sourceId: String,
    body: structured(richText),
    documentId: String,
    version: Number,
    contentHash: String,
    status: String,
    approvedBy: ref("User"),
    approvedAt: Date,
    processing: String,
  },
  {
    frozen: "published",
    indexes: [
      [{ documentId: 1, language: 1, version: 1 }, { unique: true }],
      [{ language: 1, status: 1, processing: 1 }],
    ],
  },
);

const session = z
  .strictObject({
    sessionDigest: digest,
    language,
    status: z.enum(["pending", "active", "handoff", "closed"]),
    consent: z.enum(["pending", "granted", "withdrawn"]),
    messageCount: count,
    inputTokens: count,
    outputTokens: count,
    openedAt: z.date(),
    lastActivityAt: z.date(),
    expiresAt: z.date().optional(),
  })
  .refine(
    (v) =>
      v.lastActivityAt >= v.openedAt &&
      (!v.expiresAt || v.lastActivityAt < v.expiresAt) &&
      (v.consent === "granted" ||
        v.status === "closed" ||
        (v.status === "pending" && !v.messageCount)),
  );
export const ChatSession = persistence(
  "ChatSession",
  "chatSessions",
  session,
  {
    sessionDigest: String,
    language: String,
    status: String,
    consent: String,
    messageCount: Number,
    inputTokens: Number,
    outputTokens: Number,
    openedAt: Date,
    lastActivityAt: Date,
    expiresAt: Date,
  },
  {
    privateFields: ["sessionDigest"],
    indexes: [
      [{ sessionDigest: 1 }, { unique: true }],
      [{ status: 1, expiresAt: 1 }],
    ],
  },
);

const usage = z.strictObject({
  requestId: z.uuidv4(),
  provider,
  modelId,
  period: z.iso.date(),
  inputTokens: count,
  outputTokens: count,
  requestCount: z.literal(1),
  estimatedCostMinor: count,
  currency,
  pricingVersion: version,
});
export const AiUsage = persistence(
  "AiUsage",
  "aiUsage",
  usage,
  {
    requestId: String,
    provider: String,
    modelId: String,
    period: String,
    inputTokens: Number,
    outputTokens: Number,
    requestCount: Number,
    estimatedCostMinor: Number,
    currency: String,
    pricingVersion: Number,
  },
  {
    frozen: true,
    indexes: [
      [{ requestId: 1 }, { unique: true }],
      [{ period: 1, provider: 1, modelId: 1 }],
    ],
  },
);
