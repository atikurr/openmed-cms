import mongoose from "mongoose";
import { afterAll, afterEach, beforeEach, vi } from "vitest";

import { Session } from "../../src/modules/auth/credential.model.js";
import { User, Role } from "../../src/modules/auth/identity.model.js";

// A disconnected driver session supplies the expected type. All I/O is stubbed.
const client = new mongoose.mongo.MongoClient(
  "mongodb://127.0.0.1:1/openmed_isolated",
);
export const transaction = client.startSession();

export function reads(...results: unknown[]) {
  const query = vi
    .spyOn(mongoose.Query.prototype, "exec")
    .mockRejectedValue(new Error("Unexpected query"));
  for (const result of results) query.mockResolvedValueOnce(result);
  return query;
}

beforeEach(() => {
  vi.spyOn(mongoose.connection, "transaction").mockImplementation(
    async (work) => work(transaction),
  );
  vi.spyOn(User.collection, "updateOne").mockResolvedValue({
    matchedCount: 1,
    modifiedCount: 1,
    acknowledged: true,
    upsertedCount: 0,
    upsertedId: null,
  });
  vi.spyOn(Role.collection, "updateOne").mockResolvedValue({
    matchedCount: 1,
    modifiedCount: 1,
    acknowledged: true,
    upsertedCount: 0,
    upsertedId: null,
  });
  vi.spyOn(Session.collection, "updateMany").mockResolvedValue({
    matchedCount: 1,
    modifiedCount: 1,
    acknowledged: true,
    upsertedCount: 0,
    upsertedId: null,
  });
  vi.spyOn(mongoose.Model.prototype, "save").mockImplementation(async function (
    this: mongoose.Document,
  ) {
    return this;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await transaction.endSession();
  await client.close();
});
