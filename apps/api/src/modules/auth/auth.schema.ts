import { Schema, type Types } from "mongoose";

import type { z } from "zod";

export const schemaOptions = {
  strict: "throw",
  strictQuery: "throw",
  timestamps: true,
  autoCreate: false,
  autoIndex: false,
  autoSearchIndex: false,
  bufferCommands: false,
  id: false,
} as const;

export const userRef = {
  type: Schema.Types.ObjectId,
  ref: "User",
  required: true,
} as const;

export const createdAt = {
  type: Date,
  required: true,
  default: Date.now,
  immutable: true,
} as const;

export const credentialVersion = {
  type: Number,
  required: true,
  min: 1,
  validate: Number.isSafeInteger,
  select: false,
} as const;

export function references(ref: string, max: number) {
  return {
    type: [{ type: Schema.Types.ObjectId, ref, required: true }],
    default: () => [],
    castNonArrays: false,
    required: true,
    validate: (ids: Types.ObjectId[]) =>
      ids.every(Boolean) &&
      ids.length <= max &&
      new Set(ids.map(String)).size === ids.length,
  } as const;
}

export function valid(schema: z.ZodType) {
  return (value: unknown) => schema.safeParse(value).success;
}

// Schema transforms do not run on lean results. Restrict lean reads to
// ordinary included paths and reject expression aliases and opt-ins.
export function protectReads(schema: Schema, hidden: readonly string[]) {
  // Only validated document writes until audited Phase 04 atomic operations exist.
  function rejectUnchecked() {
    throw new Error("Authentication requires validated document writes");
  }
  schema.pre(
    [
      "updateOne",
      "updateMany",
      "replaceOne",
      "findOneAndUpdate",
      "findOneAndReplace",
    ],
    rejectUnchecked,
  );
  schema.pre("bulkWrite", rejectUnchecked);
  schema.pre("insertMany", rejectUnchecked);
  schema.pre("save", function (options) {
    if (
      options?.validateBeforeSave === false ||
      options?.validateModifiedOnly
    ) {
      rejectUnchecked();
    }
  });
  schema.pre("distinct", () => {
    throw new Error("Authentication distinct is disabled");
  });

  function redact(_doc: unknown, value: Record<string, unknown>) {
    for (const key of hidden) delete value[key];
    delete value.__v;
    return value;
  }
  schema.set("toJSON", { transform: redact });
  schema.set("toObject", { transform: redact });
  const allowed = Object.keys(schema.paths).filter(
    (key) => !hidden.includes(key) && key !== "__v",
  );
  schema.pre(
    [
      "find",
      "findOne",
      "findOneAndUpdate",
      "findOneAndReplace",
      "findOneAndDelete",
    ],
    function () {
      const selection = this.projection() ?? {};
      if (!this.mongooseOptions().lean) {
        // A computed alias could copy a protected value into a visible path.
        if (
          Object.values(selection).some(
            (flag) => ![0, 1, true, false].includes(flag),
          )
        ) {
          throw new Error("Unsafe authentication projection");
        }
        return;
      }
      for (const [key, flag] of Object.entries(selection)) {
        if (
          !allowed.includes(key) ||
          (flag !== 1 && !(key === "_id" && flag === 0))
        ) {
          throw new Error("Unsafe authentication projection");
        }
      }
      const keys = Object.keys(selection).filter((key) => selection[key] === 1);
      const projection = Object.fromEntries(
        (keys.length ? keys : allowed).map((key) => [key, 1]),
      );
      if (selection._id === 0) projection._id = 0;
      this.schemaLevelProjections(true)
        .sanitizeProjection(true)
        .projection(projection);
    },
  );

  // Aggregation bypasses normal selection rules. Require a reviewed data
  // access path before introducing any authentication aggregation.
  schema.pre("aggregate", () => {
    throw new Error("Authentication aggregation is disabled");
  });
}
