import { z } from "zod";

import { DATABASE } from "../constants/database.constants.js";
import {
  id,
  persistence,
  ref,
  text,
  unique,
  version,
} from "../modules/shared/persistence.js";

export const dryTarget = z.discriminatedUnion("environment", [
  z.strictObject({
    environment: z.literal("test"),
    database: z.literal(DATABASE.test),
    dryRun: z.literal(true),
  }),
  z.strictObject({
    environment: z.literal("development"),
    database: z.literal(DATABASE.development),
    dryRun: z.literal(true),
  }),
]);

// Keep rejected inputs and full Zod issues out of operator reports.
export function parsePlan<T>(contract: z.ZodType<T>, input: unknown): T {
  const result = contract.safeParse(input);
  if (!result.success) throw new Error("Invalid offline plan input");
  return result.data;
}

const identifier = z
  .string()
  .max(80)
  .regex(/^[0-9]{4}_[a-z][a-z0-9_]*$/);

export const migration = z
  .strictObject({
    migrationId: identifier,
    version: version.max(9999),
    description: text(240),
    checksum: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine(
    (definition) =>
      Number(definition.migrationId.slice(0, 4)) === definition.version,
  );

const outcome = z.enum(["running", "succeeded", "failed"]);

const history = migration
  .safeExtend({
    database: z.enum([DATABASE.test, DATABASE.development]),
    actorId: id,
    status: outcome,
    startedAt: z.date(),
    finishedAt: z.date().optional(),
    failureCode: z
      .enum(["conflict", "timeout", "validation", "other"])
      .optional(),
  })
  .refine(
    (historyEntry) =>
      (historyEntry.status === "failed") ===
        Boolean(historyEntry.failureCode) &&
      (historyEntry.status !== "running") ===
        Boolean(historyEntry.finishedAt) &&
      (!historyEntry.finishedAt ||
        historyEntry.finishedAt >= historyEntry.startedAt),
  );

export const MigrationHistory = persistence(
  "MigrationHistory",
  "migrationHistory",
  history,
  {
    migrationId: { type: String, immutable: true },
    version: { type: Number, immutable: true },
    description: String,
    checksum: { type: String, immutable: true },
    actorId: ref("User"),
    database: { type: String, immutable: true },
    status: String,
    startedAt: Date,
    finishedAt: Date,
    failureCode: String,
  },
  {
    indexes: [
      [{ migrationId: 1 }, { unique: true }],
      [{ version: 1 }, { unique: true }],
      [{ status: 1, startedAt: 1 }],
    ],
  },
);

function hasUniqueOrderedVersions(records: z.output<typeof migration>[]) {
  const identifiers = records.map((record) => record.migrationId);
  if (!unique(identifiers)) return false;

  return records.every((record, index) => {
    const previous = records[index - 1];
    return !previous || record.version > previous.version;
  });
}

/** Plan a dry run only when history matches a successful prefix of the definitions. */
export function planMigrations(
  target: unknown,
  definitions: unknown,
  prior: unknown,
) {
  const scope = parsePlan(dryTarget, target);
  const entries = parsePlan(
    z.array(migration).max(9999).refine(hasUniqueOrderedVersions),
    definitions,
  );
  const previous = parsePlan(
    z.array(history).max(9999).refine(hasUniqueOrderedVersions),
    prior,
  );
  for (const [index, record] of previous.entries()) {
    const expected = entries[index];
    if (
      record.database !== scope.database ||
      record.status !== "succeeded" ||
      expected?.migrationId !== record.migrationId ||
      expected.checksum !== record.checksum
    ) {
      throw new Error("Migration history requires review");
    }
  }
  return {
    dryRun: true,
    steps: entries.map(({ migrationId, version }, index) => ({
      migrationId,
      version,
      action: index < previous.length ? "skip" : "pending",
    })),
  };
}
