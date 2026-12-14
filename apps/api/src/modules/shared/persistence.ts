import {
  Schema,
  Types,
  model,
  type SchemaDefinition,
  type IndexDefinition,
  type IndexOptions,
} from "mongoose";
import { z } from "zod";

export const id = z.instanceof(Types.ObjectId);
export const idText = z.string().regex(/^[a-f0-9]{24}$/);
export const position = z.int().min(0).max(100000);
export const version = z.int().positive().max(2147483647);

export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .max(96)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^<>\p{Cc}\p{Cf}]+$/u)
    .refine(
      (value) =>
        !/(?:javascript|vbscript|data)\s*:|\bon[a-z]+\s*=|\b(?:eval|alert|expression)\s*\(/i.test(
          value,
        ),
    );

export const https = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .max(1024)
  .refine(
    (url) =>
      !/[\s\\<>]/.test(url) &&
      URL.canParse(url) &&
      !new URL(url).username &&
      !new URL(url).password,
  );

export const unique = (items: readonly unknown[]) =>
  new Set(items).size === items.length;
export const bounded = (value: unknown, bytes: number) =>
  Buffer.byteLength(JSON.stringify(value)) <= bytes;

export const ref = (name: string) => ({
  type: Schema.Types.ObjectId,
  ref: name,
});

export const normalize = { type: String, lowercase: true, trim: true };

// Structured BSON values keep discriminated shapes without casting away unknown keys.
// Validate both individual values and the complete record before every document save.
export function isPlainData(value: unknown, depth = 0): boolean {
  if (depth > 16) return false;
  if (typeof value !== "object" || value === null) {
    return (
      value === null || ["string", "boolean", "number"].includes(typeof value)
    );
  }
  const isArray = Array.isArray(value);
  const prototype = Object.getPrototypeOf(value);
  const hasPlainPrototype = isArray
    ? prototype === Array.prototype
    : prototype === Object.prototype || prototype === null;

  if (!hasPlainPrototype) return false;

  return Object.entries(value).every(
    ([key, child]) =>
      !["constructor", "prototype", "__proto__"].includes(key) &&
      !/[.$\0]/.test(key) &&
      (!isArray || /^\d+$/.test(key)) &&
      isPlainData(child, depth + 1),
  );
}

export function structured(contract: z.ZodType, bytes = 65536) {
  const safe = (value: unknown) => isPlainData(value) && bounded(value, bytes);
  return {
    type: Schema.Types.Mixed,
    safe,
    validate: (value: unknown) =>
      safe(value) && contract.safeParse(value).success,
  };
}

type Policy = {
  indexes: [IndexDefinition, IndexOptions?][];
  frozen?: boolean | "published";
  privateFields?: string[];
};

/** Register a strict offline schema with validated document writes and explicit indexes. */
export function persistence<T extends Record<string, unknown>>(
  name: string,
  collection: string,
  contract: z.ZodType<T>,
  fields: SchemaDefinition,
  policy: Policy,
) {
  const hidden = policy.privateFields ?? [];
  const nested = Object.keys(fields).filter((key) =>
    schemaPathIsMixed(fields[key]),
  );
  function schemaPathIsMixed(field: unknown) {
    return (
      typeof field === "object" &&
      field !== null &&
      "type" in field &&
      field.type === Schema.Types.Mixed
    );
  }
  const schema = new Schema<T>(fields as SchemaDefinition<T>, {
    collection,
    strict: "throw",
    strictQuery: "throw",
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
    autoSearchIndex: false,
    optimisticConcurrency: true,
    bufferCommands: false,
    id: false,
  });
  for (const [keys, options] of policy.indexes) schema.index(keys, options);
  for (const field of hidden) schema.path(field).select(false);

  function redact(_doc: unknown, value: Record<string, unknown>) {
    for (const field of hidden) delete value[field];
    delete value.__v;
    return value;
  }

  schema.set("toJSON", { transform: redact });
  schema.set("toObject", { transform: redact });

  schema.pre("validate", function () {
    // Never overwrite failed optional casts with undefined during normalization.
    if (this.errors && Object.keys(this.errors).length) {
      throw new Error("Invalid " + name + " fields");
    }

    const fieldValues = Object.fromEntries(
      Object.keys(fields).map((key) => [key, this.get(key)]),
    );
    for (const key of nested) {
      if (
        fieldValues[key] !== undefined &&
        !schema.path(key).options.safe(fieldValues[key])
      ) {
        throw new Error("Unsafe structured field");
      }
    }

    const result = contract.safeParse(fieldValues);
    if (!result.success) throw new Error("Invalid " + name + " record");
    this.set(result.data);
  });
  // Remember the persisted state so a status downgrade cannot unlock a snapshot.
  function rememberPublication(document: {
    $locals: Record<string, unknown>;
    get(key: string): unknown;
  }) {
    document.$locals.locked =
      policy.frozen === "published" && document.get("status") !== "draft";
  }

  schema.post("init", rememberPublication);
  schema.post("save", rememberPublication);

  function reject() {
    throw new Error("Restricted persistence operation");
  }
  schema.pre("save", function (options) {
    if (
      options?.validateBeforeSave === false ||
      options?.validateModifiedOnly
    ) {
      reject();
    }
    if (this.isNew) return;

    const publishingExistingDraft =
      policy.frozen === "published" && this.get("status") !== "draft";

    if (
      policy.frozen === true ||
      this.$locals.locked ||
      publishingExistingDraft
    ) {
      reject();
    }
  });
  schema.pre(
    [
      "updateOne",
      "updateMany",
      "replaceOne",
      "findOneAndReplace",
      "findOneAndUpdate",
      "deleteOne",
      "deleteMany",
      "findOneAndDelete",
    ],
    reject,
  );
  schema.pre("deleteOne", { document: true, query: false }, reject);
  schema.pre("bulkWrite", reject);
  schema.pre("insertMany", reject);
  if (hidden.length) {
    schema.pre(["find", "findOne"], function () {
      if (
        this.mongooseOptions().lean ||
        Object.values(this.projection() ?? {}).some(
          (flag) => flag !== 0 && flag !== 1,
        )
      ) {
        reject();
      }
      this.schemaLevelProjections(true).sanitizeProjection(true);
    });
    schema.pre("aggregate", reject);
    schema.pre("distinct", reject);
  }
  return model<T>(name, schema);
}
