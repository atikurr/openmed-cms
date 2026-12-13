import { z } from "zod";

import {
  bounded,
  id,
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

export const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

const fieldBase = {
  fieldId: z.uuidv4(),
  name: z.enum([
    "contact_name",
    "email",
    "phone",
    "country",
    "organization",
    "device_name",
    "device_class",
    "manufacturer",
    "market",
    "project",
    "service",
    "course",
    "participants",
    "quantity",
    "preferred_date",
    "message",
    "business_role",
    "interest",
    "callback",
  ]),
  label: text(120),
  required: z.boolean(),
  position,
};

const choice = z.strictObject({ value: slug, label: text(100) });

const options = z
  .array(choice)
  .min(2)
  .max(30)
  .refine((values) => unique(values.map((option) => option.value)));

const limit = z.number().min(-1e9).max(1e9);

export const field = z
  .discriminatedUnion("type", [
    z.strictObject({
      ...fieldBase,
      type: z.enum(["text", "textarea"]),
      maxLength: z.int().min(1).max(2000),
    }),
    z.strictObject({
      ...fieldBase,
      type: z.enum(["email", "phone", "checkbox", "date"]),
    }),
    z.strictObject({
      ...fieldBase,
      type: z.enum(["select", "radio"]),
      options,
    }),
    z.strictObject({
      ...fieldBase,
      type: z.literal("number"),
      min: limit,
      max: limit,
    }),
  ])
  .refine((definition) => {
    if (definition.type === "number" && definition.min > definition.max) {
      return false;
    }
    if (definition.type === "text" && definition.maxLength > 250) return false;

    // Contact fields must use their dedicated validators.
    const isContactField =
      definition.name === "email" || definition.name === "phone";
    return !isContactField || definition.name === definition.type;
  });

export const fields = z
  .array(field)
  .min(1)
  .max(30)
  .refine(
    (items) =>
      unique(items.map((definition) => definition.name)) &&
      unique(items.map((definition) => definition.fieldId)) &&
      unique(items.map((definition) => definition.position)) &&
      bounded(items, 48000),
  );

const consent = z.strictObject({
  noticeVersion: version,
  inquiryText: text(1000),
  marketingText: text(1000).optional(),
});

export const formInput = z.strictObject({
  name: text(120),
  slug,
  category: z.enum([
    "medical_device_registration",
    "market_assessment",
    "project_partnership",
    "general_contact",
    "service_inquiry",
    "academy_training",
  ]),
  fields,
  consent,
  successMessage: text(500),
});

export const formRecord = formInput
  .extend({
    version,
    status: z.enum(["draft", "published"]),
    publishedAt: z.date().optional(),
    createdBy: id,
    updatedBy: id,
  })
  .refine(
    (form) => (form.status === "published") === Boolean(form.publishedAt),
  );

export const Form = persistence(
  "Form",
  "forms",
  formRecord,
  {
    name: String,
    slug: normalize,
    category: String,
    fields: structured(fields),
    consent: structured(consent),
    successMessage: String,
    version: Number,
    status: String,
    publishedAt: Date,
    createdBy: ref("User"),
    updatedBy: ref("User"),
  },
  {
    frozen: "published",
    indexes: [
      [{ slug: 1, version: 1 }, { unique: true }],
      [{ slug: 1, status: 1, version: -1 }],
    ],
  },
);

function answerSchemaFor(definition: z.output<typeof field>): z.ZodType {
  switch (definition.type) {
    case "text":
    case "textarea":
      return text(definition.maxLength);
    case "email":
      return email;
    case "phone":
      return phone;
    case "checkbox":
      return definition.required ? z.literal(true) : z.boolean();
    case "date":
      return z.iso.date();
    case "number":
      return z.number().min(definition.min).max(definition.max);
    case "radio":
    case "select":
      return z.enum(definition.options.map((option) => option.value));
  }
}

export function answersFor(definitions: z.output<typeof fields>) {
  const shape: Record<string, z.ZodType> = {};
  for (const definition of fields.parse(definitions)) {
    const validator = answerSchemaFor(definition);
    shape[definition.name] = definition.required
      ? validator
      : validator.optional();
  }
  return z.strictObject(shape).refine((answers) => bounded(answers, 16384));
}

// The trusted repository supplies the published document, never the submitter.
export function submissionFor(record: z.output<typeof formRecord>) {
  const form = formRecord.parse(record);
  if (form.status !== "published") throw new Error("Form is not published");
  return z.strictObject({
    formVersion: z.literal(form.version),
    noticeVersion: z.literal(form.consent.noticeVersion),
    inquiry: z.literal(true),
    marketing: form.consent.marketingText
      ? z.boolean().default(false)
      : z.literal(false).default(false),
    answers: answersFor(form.fields),
  });
}

export const submitted = z
  .strictObject({
    definitions: fields,
    values: z.record(
      z.string().max(40),
      z.union([text(2000), z.number().finite(), z.boolean()]),
    ),
  })
  .refine(
    (submission) =>
      fields.safeParse(submission.definitions).success &&
      answersFor(submission.definitions).safeParse(submission.values).success,
  );
