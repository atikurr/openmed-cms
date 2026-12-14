import assert from "node:assert/strict";
import { mock } from "node:test";
import type request from "supertest";
import { AuditLog } from "../../src/modules/auth/history.model.js";
import { Page, PageRevision } from "../../src/modules/content/content.model.js";

const base = "/api/v1/admin/pages";
const content = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Synthetic copy" }] },
  ],
};
const draft = {
  title: "Synthetic",
  slug: "Test-Page",
  canonicalPath: "/Test-Page",
  template: "standard",
  parentId: null,
  content,
};

export async function verifyPages(
  client: ReturnType<typeof request>,
  headers: Record<string, string>,
) {
  const published = () =>
    client.get("/api/v1/public/pages").query({ path: "/test-page" });
  await client.get(base).expect(401);
  await client
    .post(base)
    .set({ ...headers, "X-CSRF-Token": "bad" })
    .send(draft)
    .expect(403);
  for (const patch of [
    { createdBy: "unknown" },
    { slug: "admin", canonicalPath: "/admin" },
    { title: { $gt: "" } },
    { content: { type: "html" } },
  ]) {
    await client
      .post(base)
      .set(headers)
      .send({ ...draft, ...patch })
      .expect(422);
  }
  const created = await client.post(base).set(headers).send(draft).expect(201);
  const { id } = created.body.data;
  const url = base + "/" + id;
  assert.equal(created.body.data.slug, "test-page");
  await client.post(base).set(headers).send(draft).expect(409);
  await client
    .get(base + "/invalid")
    .set(headers)
    .expect(422);
  const list = await client
    .get(base)
    .set(headers)
    .query({
      page: 1,
      limit: 1,
      search: "Synthetic",
      status: "draft",
      template: "standard",
    })
    .expect(200);
  assert.equal(list.body.pagination.total, 1);
  assert.equal(list.body.data[0].id, id);
  await published().expect(404);
  const child = {
    ...draft,
    parentId: id,
    slug: "child",
    canonicalPath: "/test-page/child",
  };
  await client
    .post(base)
    .set(headers)
    .send({ ...child, parentId: "a".repeat(24) })
    .expect(409);
  const linked = await client.post(base).set(headers).send(child).expect(201);
  await client
    .patch(url)
    .set(headers)
    .send({ ...draft, parentId: linked.body.data.id, expectedVersion: 1 })
    .expect(409);
  const edit = () =>
    client
      .patch(url)
      .set(headers)
      .send({ ...draft, title: "Reviewed", expectedVersion: 1 });
  assert.deepEqual(
    (await Promise.all([edit(), edit()])).map((r) => r.status).sort(),
    [200, 409],
  );
  const publish = () =>
    client
      .post(url + "/publish")
      .set(headers)
      .send({ expectedVersion: 2 });
  const failure = mock.method(AuditLog.prototype, "save", async () => {
    throw new Error("Synthetic fault");
  });
  try {
    await publish().expect(503);
    assert.equal(failure.mock.callCount(), 1);
  } finally {
    failure.mock.restore();
  }
  assert.equal(await PageRevision.countDocuments({ pageId: id }), 0);
  await published().expect(404);
  assert.deepEqual(
    (await Promise.all([publish(), publish()])).map((r) => r.status).sort(),
    [200, 409],
  );
  const revision = await PageRevision.findOne({ pageId: id }).orFail();
  revision.summary = "Mutation";
  await assert.rejects(revision.save(), /Restricted/);
  await client
    .patch(url)
    .set(headers)
    .send({ ...draft, title: "Private change", expectedVersion: 3 })
    .expect(200);
  const live = await published().expect(200);
  assert.deepEqual(live.body.data, {
    title: "Reviewed",
    canonicalPath: "/test-page",
    slug: "test-page",
    template: "standard",
    content,
  });
  const saved = await client.get(url).set(headers).expect(200);
  assert.equal(saved.body.data.title, "Private change");
  assert.deepEqual(saved.body.data.content, content);
  await client
    .post(url + "/unpublish")
    .set(headers)
    .send({ expectedVersion: 4 })
    .expect(200);
  await published().expect(404);
  assert.equal(await PageRevision.countDocuments({ pageId: id }), 1);
  assert.equal(await AuditLog.countDocuments({ resourceId: id }), 5);
  const page = await Page.findById(id).orFail();
  page.status = "archived";
  await page.save();
  await client.get(url).set(headers).expect(404);
  await published().expect(404);
  console.log(
    "Page hierarchy, version races, audit rollback and published isolation passed",
  );
}
