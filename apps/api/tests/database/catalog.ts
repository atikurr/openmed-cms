import assert from "node:assert/strict";
import { mock } from "node:test";

import type request from "supertest";

import { AuditLog } from "../../src/modules/auth/history.model.js";
import {
  Package,
  Program,
  Service,
  Technology,
} from "../../src/modules/content/content.model.js";

import type { CatalogActor, CatalogActors } from "./catalog-actors.js";

type Headers = Record<string, string>;
type Client = ReturnType<typeof request>;

const origin = "http://localhost:3000";
const catalogBase = "/api/v1/admin/catalog";
const dashboardSummary = "/api/v1/admin/dashboard/summary";

const catalogModels = [
  ["services", Service],
  ["technologies", Technology],
  ["market-access", Program],
  ["packages", Package],
] as const;

function readVersion(value: unknown): number {
  assert(
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
    "Expected a valid document version",
  );

  return value;
}

function verifyHttpStatus(
  response: {
    status: number;
    body?: unknown;
  },
  expected: number,
  operation: string,
): void {
  if (response.status === expected) {
    return;
  }

  let errorCode = "UNAVAILABLE";

  const body = response.body;

  if (body && typeof body === "object" && "error" in body) {
    const error = body.error;

    if (error && typeof error === "object" && "code" in error) {
      const code = error.code;

      if (typeof code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(code)) {
        errorCode = code;
      }
    }
  }

  console.error("[CATALOG HTTP MISMATCH]", {
    operation,
    expected,
    actual: response.status,
    errorCode,
  });

  assert.equal(response.status, expected, "Unexpected catalog HTTP status");
}

async function actorHeaders(
  client: Client,
  actor: CatalogActor,
): Promise<Headers> {
  const cookie = `openmed_dev_session=${actor.token}`;

  const response = await client
    .get("/api/v1/auth/csrf")
    .set("Origin", origin)
    .set("Cookie", cookie)
    .expect(200);

  const csrfToken: unknown = response.body.data.csrfToken;

  assert(
    typeof csrfToken === "string" && csrfToken.length > 0,
    "Expected a session-bound CSRF token",
  );

  return {
    Origin: origin,
    Cookie: cookie,
    "X-CSRF-Token": csrfToken,
  };
}

export async function verifyCatalog(
  client: Client,
  headers: Headers,
  actors?: CatalogActors,
): Promise<void> {
  assert(
    actors,
    "Catalog security fixtures must be initialized before verification",
  );

  assert.equal(headers.Origin, origin);

  const editor = await actorHeaders(client, actors.editor);
  const otherEditor = await actorHeaders(client, actors.otherEditor);
  const reviewer = await actorHeaders(client, actors.reviewer);
  const seo = await actorHeaders(client, actors.seoManager);
  const sales = await actorHeaders(client, actors.salesManager);
  const support = await actorHeaders(client, actors.supportAgent);

  const counts = async (context: Headers) => {
    const response = await client
      .get(dashboardSummary)
      .set(context)
      .expect(200);

    return response.body.data.metrics;
  };

  const before = await counts(headers);
  const beforeEditor = await counts(editor);

  assert.deepEqual(await counts(sales), {});
  assert.deepEqual(await counts(support), {});

  const refs: Record<string, string> = {};
  const publishedUrls: string[] = [];

  const review = async (url: string) => {
    const response = await client
      .get(`${url}/review`)
      .set(reviewer)
      .expect(200);

    return response.body.data;
  };

  for (const [kind, model] of catalogModels) {
    console.log("[CATALOG] Checking", kind);

    const base = `${catalogBase}/${kind}`;

    const details = {
      services: {
        category: "regulatory",
      },

      technologies: {
        application: "Synthetic",
      },

      "market-access": {
        modules: ["A - Test module"],
      },

      packages: {
        tier: "Starter",
        features: ["Synthetic"],
        included: [
          {
            programId: refs["market-access"],
            key: "A",
          },
        ],
      },
    }[kind];

    const input = {
      title: "Synthetic",
      slug: `test-${kind}`,
      summary: "Synthetic",
      sortOrder: 1,
      relatedServiceIds: kind === "technologies" ? [refs.services] : [],
      details,
      body: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Sample",
              },
            ],
          },
        ],
      },
    };

    const create = (patch: Record<string, unknown> = {}) =>
      client
        .post(base)
        .set(editor)
        .send({
          ...input,
          ...patch,
        });

    // Reject client-controlled publication state.
    await create({
      status: "published",
    }).expect(422);

    if (kind === "packages") {
      await create({
        details: {
          ...details,
          included: [
            {
              programId: refs.services,
              key: "A",
            },
          ],
        },
      }).expect(409);
    }

    const created = await create().expect(201);

    const id: unknown = created.body.data.id;

    assert(
      typeof id === "string" && /^[a-f0-9]{24}$/.test(id),
      "Expected a valid catalog identifier",
    );

    refs[kind] = id;

    const url = `${base}/${id}`;
    const initialVersion = readVersion(created.body.data.version);

    // Preserve the existing slug conflict verification.
    await create().expect(409);

    // Assigned editors may access their own private drafts.
    const ownDraft = await client.get(url).set(editor).expect(200);

    assert.equal(ownDraft.body.data.title, input.title);
    assert.equal(ownDraft.body.data.version, initialVersion);

    // Other users must not receive private draft data.
    for (const context of [otherEditor, seo, headers]) {
      await client.get(url).set(context).expect(404);

      const search = await client
        .get(base)
        .query({
          search: input.title,
          status: "draft",
        })
        .set(context)
        .expect(200);

      assert(!search.body.data.some((item: { id: string }) => item.id === id));
    }

    // Roles without pages.read cannot access catalog data.
    for (const context of [sales, support]) {
      await client.get(base).set(context).expect(403);

      await client
        .get(base)
        .query({ search: input.title })
        .set(context)
        .expect(403);

      await client.get(url).set(context).expect(403);
    }

    // Diagnose cross-editor mutation failures without exposing secrets.
    const unauthorizedEdit = await client
      .patch(url)
      .set(otherEditor)
      .send({
        ...input,
        expectedVersion: initialVersion,
      });

    verifyHttpStatus(
      unauthorizedEdit,
      404,
      `${kind}: cross-editor private draft edit`,
    );

    // Review access is separate from ordinary draft access.
    await client.get(`${url}/review`).set(editor).expect(403);

    const initialReview = await review(url);

    assert.equal(initialReview.assignedTo, actors.editor.userId);
    assert.equal(initialReview.contentVersion, 1);
    assert.equal(initialReview.approvedBy, null);

    const publish = (expectedVersion: number) =>
      client.post(`${url}/publish`).set(reviewer).send({ expectedVersion });

    // Publication must require independent revision approval.
    await publish(initialVersion).expect(403);

    await client
      .post(`${url}/publish`)
      .set(editor)
      .send({
        expectedVersion: initialVersion,
      })
      .expect(403);

    // A reviewer must approve the exact current content revision.
    await client
      .post(`${url}/approve`)
      .set(reviewer)
      .send({
        expectedVersion: initialVersion,
        expectedContentVersion: 2,
      })
      .expect(409);

    const approval = await client
      .post(`${url}/approve`)
      .set(reviewer)
      .send({
        expectedVersion: initialVersion,
        expectedContentVersion: 1,
      })
      .expect(200);

    assert.equal(approval.body.data.approvedBy, actors.reviewer.userId);

    assert.equal(approval.body.data.approvedVersion, 1);

    const approvedVersion = readVersion(approval.body.data.version);

    // Stale optimistic concurrency versions must be rejected.
    await publish(initialVersion).expect(409);

    // An audit write failure must roll back publication.
    const auditFilter = {
      resourceId: id,
      action: `${model.collection.name}.publish`,
    };

    const auditCount = await AuditLog.countDocuments(auditFilter);

    const fault = mock.method(AuditLog.prototype, "save", async () => {
      throw new Error("Synthetic audit failure");
    });

    try {
      await publish(approvedVersion).expect(503);
    } finally {
      fault.mock.restore();
    }

    const rolledBack = await model.collection.findOne({
      slug: input.slug,
    });

    assert(rolledBack);
    assert.equal(rolledBack.status, "draft");
    assert.equal(rolledBack.__v, approvedVersion);
    assert.equal(rolledBack.publishedSnapshot, undefined);

    assert.equal(await AuditLog.countDocuments(auditFilter), auditCount);

    // Concurrent publishers must not both succeed.
    const outcomes = await Promise.all([
      publish(approvedVersion),
      publish(approvedVersion),
    ]);

    assert.deepEqual(
      outcomes.map((response) => response.status).sort(),
      [200, 409],
    );

    const published = await review(url);

    assert.equal(published.status, "published");

    const publishedVersion = readVersion(published.version);

    // Editing a published resource must preserve its public snapshot.
    await client
      .patch(url)
      .set(editor)
      .send({
        ...input,
        title: "Edited",
        expectedVersion: publishedVersion,
      })
      .expect(200);

    const stored = await model.collection.findOne({
      slug: input.slug,
    });

    assert(stored);
    assert.equal(stored.publishedSnapshot?.title, "Synthetic");
    assert.equal(stored.title, "Edited");

    const editedReview = await review(url);

    assert.equal(editedReview.contentVersion, 2);
    assert.equal(editedReview.approvedBy, null);
    assert.equal(editedReview.approvedVersion, null);

    // Non-assigned readers receive only the published snapshot.
    for (const context of [otherEditor, seo]) {
      const visible = await client.get(url).set(context).expect(200);

      assert.equal(visible.body.data.title, "Synthetic");
      assert.equal(visible.body.data.version, null);
    }

    const editorSearch = await client
      .get(base)
      .query({ search: "Edited" })
      .set(editor)
      .expect(200);

    assert.equal(editorSearch.body.data.length, 1);

    const privateSearch = await client
      .get(base)
      .query({ search: "Edited" })
      .set(seo)
      .expect(200);

    assert.equal(privateSearch.body.data.length, 0);

    // Editors cannot withdraw a published resource.
    await client
      .post(`${url}/unpublish`)
      .set(editor)
      .send({
        expectedVersion: readVersion(editedReview.version),
      })
      .expect(403);

    publishedUrls.push(url);

    console.log("[CATALOG] Verified", kind);
  }

  // Dashboard counts must reflect published resources.
  const publishedCounts = await counts(headers);

  for (const name of ["services", "technologies", "programs", "packages"]) {
    assert.equal(publishedCounts[name], before[name] + 1);
  }

  // Published dependencies must prevent unsafe withdrawal.
  for (const kind of ["services", "market-access"]) {
    const url = `${catalogBase}/${kind}/${refs[kind]}`;
    const current = await review(url);

    await client
      .post(`${url}/unpublish`)
      .set(reviewer)
      .send({
        expectedVersion: readVersion(current.version),
      })
      .expect(409);
  }

  // Withdraw dependent resources before their dependencies.
  for (const url of publishedUrls.reverse()) {
    const current = await review(url);

    await client
      .post(`${url}/unpublish`)
      .set(reviewer)
      .send({
        expectedVersion: readVersion(current.version),
      })
      .expect(200);

    await client.get(url).set(otherEditor).expect(404);
  }

  const after = await counts(headers);
  const afterEditor = await counts(editor);

  assert.equal(after.servicesDraft, before.servicesDraft);

  assert.equal(afterEditor.servicesDraft, beforeEditor.servicesDraft + 1);

  console.log(
    "Catalog authorization, approval, snapshot isolation, " +
      "transaction rollback, concurrency and counts verified",
  );
}
