import { z } from "zod";

import { AppError } from "../../errors/app.error.js";
import { position } from "../shared/persistence.js";
import { publicSlug } from "./blocks.js";
import { details, resourceInput } from "./content.model.js";

export const publicKinds = z.enum([
  "services",
  "technologies",
  "market-access",
  "packages",
  "posts",
  "case-studies",
  "training-programs",
]);

export type PublicKind = z.infer<typeof publicKinds>;

const schemas = {
  services: details.Service,
  technologies: details.Technology,
  "market-access": details.Program,
  packages: details.Package,
  posts: details.Post,
  "case-studies": details.CaseStudy,
  "training-programs": details.TrainingProgram,
};

export function publishedContract(kind: PublicKind) {
  return resourceInput.extend({
    sortOrder: position,
    details: schemas[kind],
  });
}

export type PublishedContent = z.infer<
  ReturnType<typeof publishedContract>
>;

export const publicListQuery = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,3}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(1000))
    .default(1),

  limit: z
    .string()
    .regex(/^[1-9]\d{0,1}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(24))
    .default(12),

  search: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value))
    .optional(),
});

export type PublicListQuery = z.infer<typeof publicListQuery>;

export const publicDetailQuery = z.strictObject({});

export const publicContentSlug = publicSlug;

export function parsePublicInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
): T {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new AppError("Invalid public content request.", {
      statusCode: 422,
      code: "VALIDATION_ERROR",
    });
  }

  return parsed.data;
}

export function parsePublishedContent(
  kind: PublicKind,
  value: {
    publishedAt: unknown;
    publishedSnapshot: unknown;
  },
  now: Date,
) {
  const date = z.date().safeParse(value.publishedAt);

  const content = publishedContract(kind).safeParse(
    value.publishedSnapshot,
  );

  if (
    !date.success ||
    !content.success ||
    !Number.isFinite(date.data.getTime()) ||
    date.data.getTime() > now.getTime()
  ) {
    return null;
  }

  return {
    content: content.data,
    publishedAt: date.data.toISOString(),
  };
}

export type PublicReference = {
  slug: string;
  title: string;
};

export type PublicProgramReference = PublicReference & {
  key: "A" | "B" | "C" | "D";
  module: string;
};

export function publicDetails(
  content: PublishedContent,
) {
  const value = content.details;

  if ("tier" in value) {
    return {
      tier: value.tier,
      features: value.features,
      ...(value.price ? { price: value.price } : {}),
    };
  }

  return value;
}

export function publicListItem(
  publication: NonNullable<
    ReturnType<typeof parsePublishedContent>
  >,
) {
  const { content, publishedAt } = publication;

  return {
    title: content.title,
    slug: content.slug,
    summary: content.summary,
    details: publicDetails(content),
    publishedAt,
  };
}