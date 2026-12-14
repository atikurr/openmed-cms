import { randomUUID } from "node:crypto";

import express from "express";
import { Types } from "mongoose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { errorMiddleware } from "../../src/middlewares/error.middleware.js";
import * as authorization from "../../src/modules/auth/authorization.js";
import { AuditLog } from "../../src/modules/auth/history.model.js";
import { matrix, type Principal } from "../../src/modules/auth/permissions.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { Page, PageRevision } from "../../src/modules/content/content.model.js";
import {
  newSection,
  sectionSnapshot,
} from "../../src/modules/pages/repository.js";
import { pageRoutes, publishedPages } from "../../src/modules/pages/routes.js";
import { draft } from "../../src/modules/pages/validation.js";
import { reads } from "../fixtures/auth-store.js";

const identity = {
  title: "Sample",
  slug: "sample",
  canonicalPath: "/sample",
  template: "standard",
};
const input = draft.parse({
  ...identity,
  parentId: null,
  content: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Public copy" }] },
    ],
  },
});
function fixture(role: keyof typeof matrix = "administrator") {
  const actor: Principal = {
    id: new Types.ObjectId().toString(),
    roles: [role],
    permissions: [...matrix[role]],
    recent: true,
  };
  const principal = vi
    .spyOn(authorization, "principal")
    .mockResolvedValue(actor);
  const page = new Page({ ...identity, draftVersion: 1, status: "draft" });
  const section = newSection(page, input.content);
  const app = express();
  app.use(express.json());
  // These tests isolate route policy from real session and CSRF integration tests.
  const cookie = sessionCookie("development", "http://localhost:3000");
  app.use(
    "/pages",
    pageRoutes(
      (_req, res, next) => {
        res.locals.actor = actor;
        res.locals.requestId = randomUUID();
        next();
      },
      (_req, _res, next) => next(),
      cookie,
    ),
  );
  app.use("/live", publishedPages);
  app.use(errorMiddleware);
  return {
    client: request(app),
    page,
    section,
    url: "/pages/" + String(page._id),
    principal,
  };
}

describe("Page HTTP contracts with disconnected storage", () => {
  it("returns a bounded list without draft content or actor references", async () => {
    const { client, page } = fixture();
    const query = reads(1, [page]);
    const response = await client
      .get("/pages")
      .query({
        search: "a.*",
        template: "standard",
        status: "draft",
        order: "asc",
        sort: "title",
      })
      .expect(200);
    expect(response.body.data[0]).toMatchObject({
      title: "Sample",
      version: 1,
    });
    expect(response.body.data[0]).not.toHaveProperty("content");
    expect(response.body.data[0]).not.toHaveProperty("createdBy");
    expect(query).toHaveBeenCalledTimes(2);
  });
  it("loads only a single compatible section", async () => {
    const { client, page, section, url } = fixture();
    reads(page, [section], page, [section, section], null);
    const result = await client.get(url).expect(200);
    expect(result.body.data.content).toEqual(input.content);
    await client.get(url).expect(409);
    await client.get(url).expect(404);
  });
  it("creates the draft and records a scoped audit event", async () => {
    const { client } = fixture();
    const audit = vi.spyOn(AuditLog.prototype, "save");
    const result = await client.post("/pages").send(input).expect(201);
    expect(result.body.data).toMatchObject({ status: "draft", version: 1 });
    const events = audit.mock.contexts.filter(
      (record) => record instanceof AuditLog,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: "pages.create",
      resourceType: "pages",
      outcome: "success",
    });
  });
  it("validates parent prefix and refuses a missing parent", async () => {
    const { client, page } = fixture();
    reads(page, null, page);
    const child = {
      ...input,
      parentId: String(page._id),
      slug: "nested",
      canonicalPath: "/sample/nested",
    };
    await client.post("/pages").send(child).expect(201);
    await client.post("/pages").send(child).expect(409);
    await client
      .post("/pages")
      .send({ ...child, canonicalPath: "/nested" })
      .expect(409);
  });
  it("requires a fresh principal even after successful middleware", async () => {
    const { client, principal } = fixture();
    principal.mockResolvedValue(null);
    await client.post("/pages").send(input).expect(401);
  });
  it("rejects changes without matching grants", async () => {
    const { client, url } = fixture("seo-manager");
    await client.post("/pages").send(input).expect(403);
    await client
      .patch(url)
      .send({ ...input, expectedVersion: 1 })
      .expect(403);
    await client
      .post(url + "/publish")
      .send({ expectedVersion: 1 })
      .expect(403);
  });
  it("rejects an editor publishing directly", async () => {
    const { client, url } = fixture("content-editor");
    await client
      .post(url + "/publish")
      .send({ expectedVersion: 1 })
      .expect(403);
  });
  it("updates the draft once and rejects stale versions", async () => {
    const { client, page, section, url } = fixture();
    reads(page, [section], page, [section]);
    const update = { ...input, title: "New", expectedVersion: 1 };
    const response = await client.patch(url).send(update).expect(200);
    expect(response.body.data).toMatchObject({ version: 2, title: "New" });
    await client.patch(url).send(update).expect(409);
  });
  it("publishes and withdraws without allowing live path changes", async () => {
    const { client, page, section, url } = fixture();
    reads(page, [section], page, [section], page, [section], page, [section]);
    await client
      .post(url + "/publish")
      .send({ expectedVersion: 1 })
      .expect(200);
    expect(page.publishedRevisionId).toBeDefined();
    await client
      .patch(url)
      .send({
        ...input,
        slug: "other",
        canonicalPath: "/other",
        expectedVersion: 2,
      })
      .expect(409);
    await client
      .post(url + "/unpublish")
      .send({ expectedVersion: 2 })
      .expect(200);
    expect(page.publishedRevisionId).toBeUndefined();
    await client
      .post(url + "/unpublish")
      .send({ expectedVersion: 3 })
      .expect(409);
  });
  it("serves only the referenced revision and refuses missing snapshots", async () => {
    const { client, page, section } = fixture();
    const revision = new PageRevision({
      snapshot: { page: identity, blocks: [sectionSnapshot(section)] },
    });
    page.publishedRevisionId = revision._id;
    page.title = "Private change";
    reads(page, revision, page, null, null);
    const live = () => client.get("/live").query({ path: "/sample" });
    const response = await live().expect(200);
    expect(response.body.data).toEqual({ ...identity, content: input.content });
    await live().expect(404);
    await live().expect(404);
  });
});
