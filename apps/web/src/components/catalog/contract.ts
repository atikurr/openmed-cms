import { z } from "zod";
import { documentSchema, identifier } from "../pages/contract";

export const row = z.object({
  id: identifier,
  title: z.string(),
  slug: z.string(),
  summary: z.string(),
  body: documentSchema,
  sortOrder: z.int(),
  relatedServiceIds: z.array(identifier),
  version: z.int().nonnegative().nullable(),
  status: z.enum(["draft", "published"]),
  details: z.object({
    category: z.string().optional(),
    application: z.string().optional(),
    modules: z.array(z.string()).optional(),
    features: z.array(z.string()).optional(),
    tier: z.string().optional(),
    included: z
      .array(
        z.object({
          programId: identifier,
          key: z.string(),
        }),
      )
      .optional(),
    price: z
      .object({
        minorUnits: z.int(),
        currency: z.string(),
      })
      .optional(),
    tags: z.array(z.string()).optional(),
    challenge: z.string().optional(),
    outcome: z.string().optional(),
    audience: z.string().optional(),
    durationMinutes: z.int().positive().optional(),
  }),
});

export type Item = z.infer<typeof row>;

export const workflowResult = z.object({
  id: identifier,
  status: z.enum(["draft", "published"]),
  version: z.int().nonnegative(),
  updatedAt: z.string(),
});
