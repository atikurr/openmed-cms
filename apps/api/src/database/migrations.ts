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
  .refine((v) => Number(v.migrationId.slice(0, 4)) === v.version);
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
    (v) =>
      (v.status === "failed") === Boolean(v.failureCode) &&
      (v.status !== "running") === Boolean(v.finishedAt) &&
      (!v.finishedAt || v.finishedAt >= v.startedAt),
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

function ordered(records: z.output<typeof migration>[]) {
  return (
    unique(records.map((r) => r.migrationId)) &&
    records.every((record, i) => !i || record.version > records[i - 1]!.version)
  );
}

// Only a matching succeeded prefix can be skipped. Never retry ambiguous history.
export function planMigrations(
  target: unknown,
  definitions: unknown,
  prior: unknown,
) {
  const scope = parsePlan(dryTarget, target);
  const entries = parsePlan(
    z.array(migration).max(9999).refine(ordered),
    definitions,
  );
  const previous = parsePlan(z.array(history).max(9999).refine(ordered), prior);
  for (const [i, record] of previous.entries()) {
    const expected = entries[i];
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
    steps: entries.map(({ migrationId, version }, i) => ({
      migrationId,
      version,
      action: i < previous.length ? "skip" : "pending",
    })),
  };
}
