import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { Types } from "mongoose";

import type request from "supertest";

import { digest } from "../../src/modules/auth/auth.tokens.js";
import {
  accountChanges,
  principal,
} from "../../src/modules/auth/authorization.js";
import { Session } from "../../src/modules/auth/credential.model.js";
import { disposableGuard } from "../../src/modules/auth/disposable.js";
import { Role, User } from "../../src/modules/auth/identity.model.js";
import {
  atomic,
  revokeRecords,
} from "../../src/modules/auth/session.repository.js";
import { sessionCookie } from "../../src/modules/auth/session.cookie.js";
import { Service } from "../../src/modules/content/content.model.js";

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
  status: string;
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

  assert(typeof csrfToken === "string" && csrfToken.length > 0);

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

export async function verifyCatalogSessionSecurity(
  client: Client,
  root: Headers,
  actors: CatalogActors,
  replica: string,
  owned: () => void,
): Promise<void> {
  const guard = disposableGuard(replica, owned);

  guard();

  const rootToken = sessionCookie("development", origin).read(root.Cookie);

  assert(rootToken);

  const rootPrincipal = await atomic((transaction) =>
    principal(rootToken, transaction),
  );

  assert(rootPrincipal);
  assert(rootPrincipal.recent);
  assert(rootPrincipal.roles.includes("super-admin"));

  const changeAccount = accountChanges(replica, owned);

  const editor = await actorHeaders(client, actors.editor);

  const reviewer = await actorHeaders(client, actors.reviewer);

  const otherEditor = await actorHeaders(client, actors.otherEditor);

  const input = {
    title: "Synthetic Account Security",
    slug: `account-security-${randomUUID()}`,
    summary: "Synthetic account eligibility verification",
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
              text: "Synthetic account security fixture",
            },
          ],
        },
      ],
    },
  };

  const created = await client.post(base).set(editor).send(input).expect(201);

  const id: unknown = created.body.data.id;

  assert(typeof id === "string" && /^[a-f0-9]{24}$/.test(id));

  const resourceId = new Types.ObjectId(id);
  const url = `${base}/${id}`;

  async function review(headers: Headers = root): Promise<WorkflowState> {
    const response = await client.get(`${url}/review`).set(headers).expect(200);

    return workflowState(response.body.data);
  }

  async function assertUnchanged(expected: WorkflowState): Promise<void> {
    guard();

    const actual = await review();

    assert.equal(actual.version, expected.version);

    assert.equal(actual.contentVersion, expected.contentVersion);

    assert.equal(actual.assignedTo, expected.assignedTo);

    assert.equal(actual.approvedBy, expected.approvedBy);

    assert.equal(actual.approvedVersion, expected.approvedVersion);

    assert.equal(actual.status, expected.status);

    const stored = await Service.collection.findOne({
      _id: resourceId,
    });

    assert(stored);
    assert.equal(stored.status, "draft");
    assert.equal(stored.publishedSnapshot, undefined);
  }

  let state = await review();

  assert.equal(state.assignedTo, actors.editor.userId);
  assert.equal(state.status, "draft");
  assert.equal(state.approvedBy, null);

  // Disable a dedicated synthetic assignment target
  // through the existing guarded account operation.
  guard();

  const disabled = await changeAccount(
    rootToken,
    new Types.ObjectId(actors.otherEditor.userId),
    "disable",
    randomUUID(),
  );

  assert.equal(disabled, true);

  const disabledAccount = await User.findById(
    actors.otherEditor.userId,
  ).orFail();

  assert.equal(disabledAccount.status, "disabled");

  // A disabled account must not receive assignments.
  await client
    .post(`${url}/assign`)
    .set(root)
    .send({
      expectedVersion: state.version,
      assignedTo: actors.otherEditor.userId,
    })
    .expect(409);

  await assertUnchanged(state);

  // Disabling the account must invalidate its session.
  await client.get("/api/v1/auth/me").set(otherEditor).expect(401);

  await client.get(base).set(otherEditor).expect(401);

  // Obtain a valid independent approval before changing
  // the reviewer's permissions.
  const approval = await client
    .post(`${url}/approve`)
    .set(reviewer)
    .send({
      expectedVersion: state.version,
      expectedContentVersion: state.contentVersion,
    })
    .expect(200);

  state = workflowState(approval.body.data);

  assert.equal(state.approvedBy, actors.reviewer.userId);
  assert.equal(state.approvedVersion, state.contentVersion);

  // Remove publication authority through the existing
  // guarded role-management operation.
  guard();

  const replacementRole = await Role.findOne({
    slug: "content-editor",
    isSystem: true,
    disabledAt: null,
    deletedAt: null,
  }).orFail();

  const changed = await changeAccount(
    rootToken,
    new Types.ObjectId(actors.reviewer.userId),
    [replacementRole._id],
    randomUUID(),
  );

  assert.equal(changed, true);

  const changedAccount = await User.findById(actors.reviewer.userId).orFail();

  assert.deepEqual(changedAccount.roleIds.map(String), [
    String(replacementRole._id),
  ]);

  // Role changes must revoke previously issued sessions.
  await client.get("/api/v1/auth/me").set(reviewer).expect(401);

  // Stored approval alone is insufficient when the
  // original approver is no longer eligible.
  await client
    .post(`${url}/publish`)
    .set(root)
    .send({
      expectedVersion: state.version,
    })
    .expect(403);

  await assertUnchanged(state);

  // Replace the invalid approval with an eligible,
  // independent Super Admin approval.
  const replacementApproval = await client
    .post(`${url}/approve`)
    .set(root)
    .send({
      expectedVersion: state.version,
      expectedContentVersion: state.contentVersion,
    })
    .expect(200);

  state = workflowState(replacementApproval.body.data);

  assert.equal(state.approvedBy, rootPrincipal.id);

  // Explicitly revoke the editor's active session using
  // the existing session repository.
  guard();

  const revoked = await atomic((transaction) =>
    revokeRecords(
      new Types.ObjectId(actors.editor.userId),
      new Date(),
      transaction,
    ),
  );

  assert(revoked >= 1);

  await client.get("/api/v1/auth/me").set(editor).expect(401);

  await client.get(url).set(editor).expect(401);

  await client
    .patch(url)
    .set(editor)
    .send({
      ...input,
      title: "Rejected revoked-session edit",
      expectedVersion: state.version,
    })
    .expect(401);

  await assertUnchanged(state);

  // Simulate an older TOTP-authenticated session without
  // changing its expiry or granting any new authority.
  guard();

  const sessionFilter = {
    userId: new Types.ObjectId(rootPrincipal.id),
    tokenHash: digest(rootToken),
    assurance: "totp" as const,
    revokedAt: null,
  };

  const originalSession = await Session.collection.findOne(sessionFilter);

  assert(originalSession);
  assert(originalSession.createdAt instanceof Date);

  const originalCreatedAt = originalSession.createdAt;

  try {
    const aged = await Session.collection.updateOne(
      {
        ...sessionFilter,
        _id: originalSession._id,
      },
      {
        $set: {
          createdAt: new Date(Date.now() - 6 * 60 * 1000),
        },
      },
    );

    assert.equal(aged.matchedCount, 1);
    assert.equal(aged.modifiedCount, 1);

    const agedPrincipal = await atomic((transaction) =>
      principal(rootToken, transaction),
    );

    assert(agedPrincipal);
    assert.equal(agedPrincipal.recent, false);

    // Authentication remains valid for ordinary reads.
    await client.get("/api/v1/auth/me").set(root).expect(200);

    await client.get(base).set(root).expect(200);

    // Sensitive workflow operations require recent TOTP.
    await client.get(`${url}/review`).set(root).expect(403);

    await client
      .post(`${url}/assign`)
      .set(root)
      .send({
        expectedVersion: state.version,
        assignedTo: actors.editor.userId,
      })
      .expect(403);

    await client
      .post(`${url}/approve`)
      .set(root)
      .send({
        expectedVersion: state.version,
        expectedContentVersion: state.contentVersion,
      })
      .expect(403);

    await client
      .post(`${url}/embargo`)
      .set(root)
      .send({
        expectedVersion: state.version,
        embargoUntil: new Date(Date.now() + 3600000).toISOString(),
      })
      .expect(403);

    await client
      .post(`${url}/publish`)
      .set(root)
      .send({
        expectedVersion: state.version,
      })
      .expect(403);

    await client
      .post(`${url}/unpublish`)
      .set(root)
      .send({
        expectedVersion: state.version,
      })
      .expect(403);
  } finally {
    // Restore only the original timestamp of this
    // explicitly identified disposable test session.
    guard();

    const restored = await Session.collection.updateOne(
      {
        ...sessionFilter,
        _id: originalSession._id,
      },
      {
        $set: {
          createdAt: originalCreatedAt,
        },
      },
    );

    assert.equal(restored.matchedCount, 1);
  }

  await assertUnchanged(state);

  guard();

  console.log(
    "Catalog account eligibility, approver permission " +
      "withdrawal, session revocation and recent TOTP passed",
  );
}
