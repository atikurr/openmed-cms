import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import mongoose from "mongoose";

import { indexManifest } from "../../src/database/registry.js";
import { User } from "../../src/modules/auth/identity.model.js";
import {
  PageRevision,
  snapshot,
} from "../../src/modules/content/content.model.js";

type Database = NonNullable<typeof mongoose.connection.db>;

export async function installManifest(database: Database) {
  assert.equal(indexManifest.length, 41);
  let explicit = 0;
  for (const entry of indexManifest) {
    const model = mongoose.model(entry.modelName);
    await database.createCollection(entry.collection);
    await model.createIndexes();
    const installed = await database
      .collection(entry.collection)
      .listIndexes()
      .toArray();
    assert.equal(installed.length, entry.indexes.length + 1);
    assert(installed.some((index) => index.name === "_id_"));
    for (const expected of entry.indexes) {
      const actual = installed.find((index) => index.name === expected.name);
      assert(actual);
      assert.deepEqual(
        Object.entries(actual.key),
        Object.entries(expected.keys),
      );
      assert.equal(actual.unique ?? false, expected.unique);
      assert.equal(actual.sparse ?? false, expected.sparse);
      assert.equal(actual.expireAfterSeconds, expected.ttl);
      assert.deepEqual(actual.partialFilterExpression, expected.partial);
      explicit++;
    }
  }
  assert.equal(explicit, 82);
  assert.equal((await database.listCollections().toArray()).length, 41);
  console.log("Manifest verified", { explicit, automatic: 41 });
}

export async function verifyConstraints(database: Database) {
  // Raw probes isolate server enforcement from Mongoose validation.
  const probes = {
    roles: { slug: "super-admin" },
    permissions: { key: "users.read" },
    sessions: { tokenHash: "a".repeat(64) },
    passwordResets: { tokenHash: "b".repeat(64) },
    pages: { canonicalPath: "/fixture" },
    pageRevisions: { pageId: new mongoose.Types.ObjectId(), revisionNumber: 1 },
    siteSettings: { key: "site" },
    seoSettings: {
      resourceType: "page",
      resourceId: new mongoose.Types.ObjectId(),
    },
    redirects: { source: "/previous" },
    aiUsage: { requestId: randomUUID() },
  };
  for (const [name, fields] of Object.entries(probes)) {
    const collection = database.collection(name);
    if (!(await collection.findOne(fields)))
      await collection.insertOne({ ...fields });
    await assert.rejects(collection.insertOne({ ...fields }), { code: 11000 });
  }

  const leads = database.collection("leads");
  const submissionDigest = "d".repeat(64);
  await leads.insertMany([
    { reference: "one", submissionDigest },
    { reference: "two", submissionDigest },
    { reference: "three" },
    { reference: "four", submissionDigest: null },
  ]);
  const indexed = await leads
    .find({})
    .hint("submissionDigest_1_createdAt_-1")
    .toArray();
  assert.deepEqual(indexed.map((lead) => lead.reference).sort(), [
    "one",
    "two",
  ]);
  assert.equal(await leads.countDocuments(), 4);
  console.log("Unique constraints and partial digest verified");
}

export async function verifyTransactions(database: Database) {
  const records = database.collection("redirects");
  const session = await mongoose.startSession();
  try {
    for (const action of ["commit", "rollback"]) {
      const filter = {
        source: { $in: ["/first-" + action, "/second-" + action] },
      };
      const transaction = session.withTransaction(async () => {
        for (const source of filter.source.$in) {
          await records.insertOne({ source }, { session });
        }
        assert.equal(await records.countDocuments(filter, { session }), 2);
        if (action === "rollback") throw new Error("Intentional rollback");
      });
      if (action === "rollback")
        await assert.rejects(transaction, /Intentional rollback/);
      else await transaction;
      assert.equal(
        await records.countDocuments(filter),
        action === "commit" ? 2 : 0,
      );
    }
  } finally {
    await session.endSession();
  }
  console.log("Commit and rollback verified");
}

export async function verifyModels() {
  const passwordHash =
    "$argon2id$v=19$m=65536,t=3,p=1$" + "A".repeat(22) + "$" + "B".repeat(43);
  const profile = {
    displayName: "Synthetic",
    email: " Sample@Example.test ",
    passwordHash,
  };
  assert.throws(() => new User({ ...profile, unknownField: true }), /strict/i);
  await assert.rejects(
    new User({ ...profile, email: "invalid" }).save(),
    /validation/i,
  );
  const account = await new User(profile).save();
  await assert.rejects(
    new User({ ...profile, email: "sample@example.test" }).save(),
    { code: 11000 },
  );
  const loaded = await User.findById(account._id).orFail();
  assert.equal(loaded.passwordHash, undefined);
  assert(
    !Object.hasOwn(
      await User.findById(account._id).lean().orFail(),
      "passwordHash",
    ),
  );
  for (const name of ["Session", "PasswordReset"]) {
    const credential = await mongoose.model(name).findOne().orFail();
    assert(!Object.hasOwn(credential.toObject(), "tokenHash"));
    assert.equal(credential.get("tokenHash"), undefined);
  }
  assert(!JSON.stringify(account).includes(passwordHash));
  assert.equal(
    (await User.collection.findOne({ _id: account._id }))?.passwordHash,
    passwordHash,
  );

  const draft = {
    page: {
      title: "Original",
      slug: "fixture",
      canonicalPath: "/fixture",
      template: "standard",
    },
    blocks: [
      {
        blockId: randomUUID(),
        position: 1,
        schemaVersion: 1,
        appearance: { align: "left", tone: "mint", spacing: 16 },
        enabled: true,
        visibility: { mobile: true, desktop: true, tablet: true },
        payload: { type: "hero", content: { title: "Original" } },
      },
    ],
  };
  const record = {
    pageId: new mongoose.Types.ObjectId(),
    revisionNumber: 1,
    schemaVersion: 1,
    createdBy: account._id,
    summary: "Example",
    snapshot: snapshot.parse(draft),
  };
  const revision = await new PageRevision(record).save();
  const hero = draft.blocks[0];
  assert(hero);
  hero.payload.content.title = "Edited";
  await assert.rejects(
    new PageRevision({
      ...record,
      revisionNumber: 2,
      snapshot: { unsafe: true },
    }).save(),
  );
  await assert.rejects(
    PageRevision.updateOne(
      { _id: revision._id },
      { $set: { summary: "Changed" } },
    ).exec(),
    /Restricted/,
  );
  revision.summary = "Changed";
  await assert.rejects(revision.save(), /Restricted/);
  const stored = await PageRevision.collection.findOne({ _id: revision._id });
  assert.equal(stored?.summary, "Example");
  assert.deepEqual(stored?.snapshot, record.snapshot);
  console.log("Model validation, projection and immutable snapshots verified");
}

export async function verifyExpiration(database: Database) {
  const started = Date.now();
  const expired = new Date(started - 1000);
  const durations: Record<string, number> = {};
  for (const [name, field] of [
    ["sessions", "absoluteExpiresAt"],
    ["passwordResets", "expiresAt"],
  ] as const) {
    const collection = database.collection(name);
    await collection.insertOne({ tokenHash: "c".repeat(64), [field]: expired });
  }
  while (Date.now() - started < 150000) {
    for (const name of ["sessions", "passwordResets"]) {
      if (
        !durations[name] &&
        !(await database
          .collection(name)
          .findOne({ tokenHash: "c".repeat(64) }))
      ) {
        durations[name] = Date.now() - started;
      }
    }
    if (Object.keys(durations).length === 2) {
      console.log("TTL observed in milliseconds", durations);
      return;
    }
    await sleep(1000);
  }
  throw new Error("TTL timeout");
}
