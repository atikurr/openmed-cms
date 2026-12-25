import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import type request from "supertest";

import { disposableGuard } from "../../src/modules/auth/disposable.js";

import type { CatalogActor, CatalogActors } from "./catalog-actors.js";

type Client = ReturnType<typeof request>;
type Headers = Record<string, string>;

const origin = "http://localhost:3000";
const base = "/api/v1/admin/catalog/services";

interface WorkflowState {
  id: string;
  version: number;
  contentVersion: number;
  assignedTo: string;
  approvedBy: string | null;
  approvedVersion: number | null;
  embargoUntil: string | null;
  updatedBy?: string;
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
    "Expected a valid session-bound CSRF token",
  );

  return {
    Origin: origin,
    Cookie: cookie,
    "X-CSRF-Token": csrfToken,
  };
}

function workflowState(value: WorkflowState): WorkflowState {
  assert.match(value.id, /^[a-f0-9]{24}$/);

  assert(Number.isSafeInteger(value.version) && value.version >= 0);

  assert(
    Number.isSafeInteger(value.contentVersion) && value.contentVersion >= 1,
  );

  return value;
}

function assertApprovalCleared(state: WorkflowState): void {
  assert.equal(state.approvedBy, null);
  assert.equal(state.approvedVersion, null);
}

export async function verifyCatalogSecurity(
  client: Client,
  root: Headers,
  actors: CatalogActors,
  replica: string,
  owned: () => void,
): Promise<void> {
  const guard = disposableGuard(replica, owned);

  guard();

  const editor = await actorHeaders(client, actors.editor);

  const otherEditor = await actorHeaders(client, actors.otherEditor);

  const reviewer = await actorHeaders(client, actors.reviewer);

  const seo = await actorHeaders(client, actors.seoManager);

  const sales = await actorHeaders(client, actors.salesManager);

  const support = await actorHeaders(client, actors.supportAgent);

  const input = {
    title: "Synthetic Security Workflow",
    slug: `security-${randomUUID()}`,
    summary: "Synthetic authorization verification",
    sortOrder: 1,
    relatedServiceIds: [],
    details: {
      category: "regulatory",
    },
    body: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Synthetic security fixture",
            },
          ],
        },
      ],
    },
  };

  const created = await client.post(base).set(editor).send(input).expect(201);

  const id: unknown = created.body.data.id;

  assert(typeof id === "string" && /^[a-f0-9]{24}$/.test(id));

  const url = `${base}/${id}`;

  async function review(headers: Headers = reviewer): Promise<WorkflowState> {
    const response = await client.get(`${url}/review`).set(headers).expect(200);

    return workflowState(response.body.data);
  }

  let state = await review();

  assert.equal(state.assignedTo, actors.editor.userId);
  assert.equal(state.contentVersion, 1);
  assertApprovalCleared(state);

  const initialEditor = state.updatedBy;

  assert.equal(initialEditor, actors.editor.userId);

  // Ordinary readers must not receive private drafts.
  await client.get(url).set(otherEditor).expect(404);

  await client.get(url).set(root).expect(404);

  // Assignment requires administrative authority.
  for (const headers of [editor, otherEditor, seo, sales, support]) {
    await client
      .post(`${url}/assign`)
      .set(headers)
      .send({
        expectedVersion: state.version,
        assignedTo: actors.otherEditor.userId,
      })
      .expect(403);
  }

  // Accounts without editing permissions are ineligible.
  for (const target of [
    actors.seoManager,
    actors.salesManager,
    actors.supportAgent,
  ]) {
    await client
      .post(`${url}/assign`)
      .set(reviewer)
      .send({
        expectedVersion: state.version,
        assignedTo: target.userId,
      })
      .expect(409);
  }

  // Failed assignment attempts must not mutate the record.
  const unchanged = await review();

  assert.equal(unchanged.version, state.version);
  assert.equal(unchanged.assignedTo, state.assignedTo);

  // Independent approval must reference the current revision.
  const approved = await client
    .post(`${url}/approve`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      expectedContentVersion: state.contentVersion,
    })
    .expect(200);

  state = workflowState(approved.body.data);

  assert.equal(state.approvedBy, actors.reviewer.userId);
  assert.equal(state.approvedVersion, state.contentVersion);

  const contentVersion = state.contentVersion;

  // Reassignment must invalidate existing approval.
  const reassigned = await client
    .post(`${url}/assign`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      assignedTo: actors.otherEditor.userId,
    })
    .expect(200);

  state = workflowState(reassigned.body.data);

  assert.equal(state.assignedTo, actors.otherEditor.userId);

  assert.equal(state.contentVersion, contentVersion);
  assertApprovalCleared(state);

  // Reassignment must preserve the latest editor identity.
  state = await review();

  assert.equal(state.updatedBy, initialEditor);

  await client.get(url).set(editor).expect(404);

  await client.get(url).set(otherEditor).expect(200);

  // A stale approval cannot authorize publication.
  await client
    .post(`${url}/publish`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
    })
    .expect(403);

  // Approve the reassigned revision independently.
  const approvedAgain = await client
    .post(`${url}/approve`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      expectedContentVersion: state.contentVersion,
    })
    .expect(200);

  state = workflowState(approvedAgain.body.data);

  // Changing the embargo must invalidate approval.
  const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const embargo = await client
    .post(`${url}/embargo`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      embargoUntil: future,
    })
    .expect(200);

  state = workflowState(embargo.body.data);

  assert.equal(state.embargoUntil, future);
  assert.equal(state.contentVersion, contentVersion);
  assertApprovalCleared(state);

  // Even a current approval cannot override a future embargo.
  const embargoApproval = await client
    .post(`${url}/approve`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      expectedContentVersion: state.contentVersion,
    })
    .expect(200);

  state = workflowState(embargoApproval.body.data);

  await client
    .post(`${url}/publish`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
    })
    .expect(403);

  // Removing the embargo also invalidates approval.
  const cleared = await client
    .post(`${url}/embargo`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      embargoUntil: null,
    })
    .expect(200);

  state = workflowState(cleared.body.data);

  assert.equal(state.embargoUntil, null);
  assertApprovalCleared(state);

  // An initialized revision cannot be initialized again.
  await client
    .post(`${url}/initialize-revision`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
    })
    .expect(403);

  // A privileged creator must not approve their own revision.
  const privilegedDraft = await client
    .post(base)
    .set(reviewer)
    .send({
      ...input,
      slug: `self-approval-${randomUUID()}`,
    })
    .expect(201);

  const privilegedUrl = `${base}/${privilegedDraft.body.data.id}`;

  const privilegedReview = await client
    .get(`${privilegedUrl}/review`)
    .set(reviewer)
    .expect(200);

  let privilegedState = workflowState(privilegedReview.body.data);

  await client
    .post(`${privilegedUrl}/approve`)
    .set(reviewer)
    .send({
      expectedVersion: privilegedState.version,
      expectedContentVersion: privilegedState.contentVersion,
    })
    .expect(403);

  // Reassignment must not bypass self-approval prevention.
  const privilegedAssignment = await client
    .post(`${privilegedUrl}/assign`)
    .set(root)
    .send({
      expectedVersion: privilegedState.version,
      assignedTo: actors.editor.userId,
    })
    .expect(200);

  privilegedState = workflowState(privilegedAssignment.body.data);

  await client
    .post(`${privilegedUrl}/approve`)
    .set(reviewer)
    .send({
      expectedVersion: privilegedState.version,
      expectedContentVersion: privilegedState.contentVersion,
    })
    .expect(403);

  // An independent authorized reviewer can approve.
  const independent = await client
    .post(`${privilegedUrl}/approve`)
    .set(root)
    .send({
      expectedVersion: privilegedState.version,
      expectedContentVersion: privilegedState.contentVersion,
    })
    .expect(200);

  privilegedState = workflowState(independent.body.data);

  assert.equal(privilegedState.approvedVersion, privilegedState.contentVersion);

  assert(privilegedState.approvedBy);

  assert.notEqual(privilegedState.approvedBy, actors.reviewer.userId);

  guard();

  console.log(
    "Catalog assignment, reviewer isolation, self-approval " +
      "prevention, embargo and approval invalidation passed",
  );
}
