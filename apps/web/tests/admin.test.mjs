import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  permission,
  permits,
  account,
  login,
  sessionPath,
  sessions,
  challenge,
} from "../src/lib/contracts.ts";
import {
  documentSchema,
  identifier,
} from "../src/components/pages/contract.ts";
import { queryRows } from "../src/components/admin/table-state.ts";

test("login preserves Unicode and whitespace and rejects privilege keys", () => {
  const input = {
    email: " EXAMPLE@example.test ",
    password: "  " + "আ".repeat(15) + " ",
  };
  assert.equal(login.parse(input).password, input.password);
  assert.equal(login.parse(input).email, "example@example.test");
  assert(!login.safeParse({ ...input, role: "administrator" }).success);
  for (const length of [14, 129])
    assert(
      !login.safeParse({ ...input, password: "a".repeat(length) }).success,
    );
});
test("challenge and actor DTOs cannot substitute for one another", () => {
  const pending = { id: "a".repeat(24), proof: "b".repeat(43) };
  assert(challenge.safeParse(pending).success);
  assert(!account.safeParse(pending).success);
  assert(
    !account.safeParse({
      id: pending.id,
      roles: [],
      permissions: [],
      recent: true,
    }).success,
  );
});
test("session paths reject traversal and session rows reject credentials", () => {
  assert.throws(() => sessionPath("../me"));
  const id = "a".repeat(24);
  const now = new Date().toISOString();
  const row = {
    id,
    current: true,
    createdAt: now,
    lastActivityAt: now,
    idleExpiresAt: now,
    absoluteExpiresAt: now,
  };
  assert(sessions.safeParse([row]).success);
  assert(!sessions.safeParse([{ ...row, tokenHash: "forbidden" }]).success);
});
test("table filters and sorts before pagination without mutating input", () => {
  const rows = ["Row 2", "Row 10", "Other", "Row 3"];
  const options = {
    search: "row",
    filter: "odd",
    page: 0,
    size: 1,
    sort: "label",
    descending: true,
  };
  const result = queryRows(
    rows,
    options,
    (label) => ({ label }),
    (label) => (label === "Row 2" ? "even" : "odd"),
  );
  assert.deepEqual(result, { total: 2, items: ["Row 10"] });
  assert.equal(rows[0], "Row 2");
});

test("effective grants match the explicit server catalog", () => {
  const source = readFileSync(
    new URL("../../api/src/modules/auth/permissions.ts", import.meta.url),
    "utf8",
  );
  const catalog = source.match(/"super-admin": \[([^\]]+)\]/);
  assert(catalog);
  const keys = [...catalog[1].matchAll(/"([\w.]+)"/g)].map((match) => match[1]);
  assert.deepEqual(permission.options, keys);
  assert.equal(keys.length, 22);
});

test("reject missing, unknown or duplicate grants and malformed roles", () => {
  const actor = {
    id: "a".repeat(24),
    roles: ["support-agent"],
    permissions: ["leads.read"],
    recent: true,
  };
  assert(account.safeParse(actor).success);
  for (const permissions of [
    undefined,
    [],
    ["root"],
    ["leads.read", "leads.read"],
  ])
    assert(!account.safeParse({ ...actor, permissions }).success);
  assert(!account.safeParse({ ...actor, roles: ["admin--root"] }).success);
});

test("permission requirements reject empty and unknown alternatives", () => {
  const grants = ["pages.read", "pages.edit"];
  assert(permits(grants, "pages.read"));
  assert(permits(grants, { any: ["pages.read", "leads.read"] }));
  assert(permits(grants, { all: grants }));
  assert(!permits(grants, { all: ["pages.read", "news.publish"] }));
  assert(!permits(grants, { any: ["pages.read", "unknown"] }));
  assert(!permits(grants, { all: [] }));
  assert(!permits(undefined, "pages.read"));
});

test("Page IDs reject non-canonical route segments", () => {
  assert(identifier.safeParse("a".repeat(24)).success);
  for (const value of ["../preview", "page", "A".repeat(24)])
    assert(!identifier.safeParse(value).success);
});

test("Editor preserves paragraph and mark boundaries", () => {
  const content = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Marked ",
            marks: [{ type: "bold" }, { type: "italic" }, { type: "strike" }],
          },
          { type: "text", text: "copy" },
        ],
      },
    ],
  };
  assert.deepEqual(documentSchema.parse(content), content);
});

test("Editor rejects unapproved structure and oversized UTF-8 documents", () => {
  const text = { type: "text", text: "x" };
  const paragraph = { type: "paragraph", content: [text] };
  for (const content of [
    [{ type: "heading" }],
    [{ type: "bulletList" }],
    [{ ...paragraph, content: [paragraph] }],
    [{ ...paragraph, content: [{ ...text, marks: [{ type: "link" }] }] }],
    Array(61).fill(paragraph),
    Array(10).fill({
      ...paragraph,
      content: [{ ...text, text: "界".repeat(2000) }],
    }),
  ]) {
    assert(!documentSchema.safeParse({ type: "doc", content }).success);
  }
});
