import assert from "node:assert/strict";

import mongoose from "mongoose";

import { planSeeds, seedDefinitions } from "../../src/database/seeds.js";

const target = {
  environment: "test",
  database: "openmed_isolated",
  dryRun: true,
};

function identity(key: string) {
  const [collection, value] = key.split(":");
  assert(value);
  switch (collection) {
    case "permissions":
      return { name: "Permission", filter: { key: value } };
    case "roles":
      return { name: "Role", filter: { slug: value } };
    case "seoSettings":
      return { name: "SeoSettings", filter: { resourceType: value } };
    case "chatbotSettings":
      return { name: "ChatbotSettings", filter: { key: value } };
    default:
      throw new Error("Unapproved seed");
  }
}

// Only the disposable runner can supply the authenticated connection.
export async function verifySeeds(checkOwnership: () => void, replica: string) {
  const connection = mongoose.connection;
  assert.equal(process.env.NODE_ENV, "test");
  assert.deepEqual(process.argv.slice(2), ["--disposable"]);
  assert.equal(connection.host, "127.0.0.1");
  assert.equal(connection.port, 37017);
  assert.match(replica, /^isolated-[0-9a-f-]{36}$/);
  assert.equal(connection.getClient().options.replicaSet, replica);
  assert.equal(connection.getClient().options.directConnection, true);
  assert(connection.db);
  const database = connection.db;
  const definitions = seedDefinitions();
  const plan = planSeeds(target, []);
  assert.equal(plan.steps.length, 37);

  async function execute(
    mode: "dry" | "insert",
    environment = "test",
    name = connection.name,
  ) {
    checkOwnership();
    assert.equal(process.env.NODE_ENV, "test");
    assert.equal(environment, target.environment);
    assert.equal(name, target.database);
    assert.equal(database.databaseName, target.database);
    assert.equal(connection.db, database);
    const counts = {
      inserted: 0,
      preserved: 0,
      deferred: 0,
      failed: 0,
      planned: 0,
    };
    for (const [position, step] of plan.steps.entries()) {
      const definition = definitions[position];
      assert(definition && definition.key === step.key);
      if (step.action === "deferred") {
        counts.deferred++;
        continue;
      }
      const { name, filter } = identity(step.key);
      const model = mongoose.model(name);
      try {
        if (await model.exists(filter)) {
          counts.preserved++;
        } else if (mode === "dry") {
          counts.planned++;
        } else {
          checkOwnership();
          await new model(definition.defaults).save();
          counts.inserted++;
        }
      } catch {
        counts.failed++;
        console.error("Seed execution stopped", counts);
        throw new Error("Isolated seed failure");
      }
    }
    return counts;
  }

  const permissions = database.collection("permissions");
  const roles = database.collection("roles");
  async function inventory() {
    return Promise.all(
      ["permissions", "roles", "seoSettings", "chatbotSettings"].map(
        (collection) =>
          database.collection(collection).find().sort({ _id: 1 }).toArray(),
      ),
    );
  }

  const empty = await inventory();
  await assert.rejects(execute("insert", "production"));
  await assert.rejects(execute("insert", "test", "openmed_cms"));
  const preview = await execute("dry");
  assert.deepEqual(await inventory(), empty);
  const first = await execute("insert");
  assert.equal(first.inserted, preview.planned);
  assert.equal(first.inserted, 30);
  assert.equal(first.deferred, 7);
  assert.equal(
    await roles.countDocuments({ isSystem: true, permissionIds: { $size: 0 } }),
    6,
  );
  assert.equal(await permissions.countDocuments(), 22);
  assert.equal(
    await database
      .collection("chatbotSettings")
      .countDocuments({ enabled: false }),
    1,
  );
  for (const collection of [
    "themes",
    "menus",
    "siteSettings",
    "whatsappSettings",
    "popups",
  ]) {
    assert.equal(await database.collection(collection).countDocuments(), 0);
  }

  const customization = await permissions.updateOne(
    { key: "users.read" },
    { $set: { description: "Synthetic customization" } },
  );
  assert.equal(customization.modifiedCount, 1);
  const customized = await inventory();
  const second = await execute("insert");
  assert.deepEqual(await inventory(), customized);
  assert.equal(second.inserted, 0);
  assert.equal(second.preserved, first.inserted);
  assert.equal(second.deferred, first.deferred);
  console.log("Seeds", { preview, first, second });
}
