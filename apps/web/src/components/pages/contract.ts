import { z } from "zod";

export const templates = [
  "standard",
  "home",
  "landing",
  "listing",
  "detail",
] as const;
const mark = z.strictObject({ type: z.enum(["bold", "italic", "strike"]) });
const run = z.strictObject({
  type: z.literal("text"),
  text: z.string().min(1).max(2000),
  marks: z.array(mark).max(3).optional(),
});
const paragraph = z.strictObject({
  type: z.literal("paragraph"),
  content: z.array(run).min(1).max(20),
});
export const documentSchema = z
  .strictObject({
    type: z.literal("doc"),
    content: z.array(paragraph).min(1).max(60),
  })
  .refine(
    (value) => new TextEncoder().encode(JSON.stringify(value)).length <= 48000,
  );
export type DocumentBody = z.infer<typeof documentSchema>;
export const identifier = z.string().regex(/^[a-f0-9]{24}$/);
const row = z.strictObject({
  id: identifier,
  title: z.string(),
  slug: z.string(),
  template: z.enum(templates),
  canonicalPath: z.string(),
  parentId: identifier.nullable(),
  version: z.int().positive(),
  status: z.enum(["draft", "published", "scheduled", "in_review"]),
  publishedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export const saved = z.object({ data: row });
export const detail = z.object({
  data: row.extend({ content: documentSchema }),
});
export const collection = z.object({
  data: z.array(row),
  pagination: z.object({ total: z.int().nonnegative() }),
});
export type PageRow = z.infer<typeof row>;
export type PageDetail = z.infer<typeof detail>["data"];
export type Access = { edit: boolean; publish: boolean };
