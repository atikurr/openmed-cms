import mongoose from "mongoose";
import { describe, expect, it, vi } from "vitest";

import { matrix, type Principal } from "../../src/modules/auth/permissions.js";
import { Page } from "../../src/modules/content/content.model.js";
import { authorize, missing } from "../../src/modules/pages/policy.js";
import {
  identity,
  newSection,
  sectionSnapshot,
  summary,
} from "../../src/modules/pages/repository.js";
import { transaction } from "../../src/modules/pages/service.js";
import { draft, edit, filters } from "../../src/modules/pages/validation.js";

const run = { type: "text", text: "A word ", marks: [{ type: "bold" }] };
const paragraph = {
  type: "paragraph",
  content: [run, { type: "text", text: "after" }],
};
const content = { type: "doc", content: [paragraph] };
const input = {
  title: "Sample",
  template: "standard",
  canonicalPath: "/sample",
  slug: "sample",
  parentId: null,
  content,
};

describe("Page editing boundaries", () => {
  it("preserves spaces between formatted text runs across snapshot validation", () => {
    const parsed = draft.parse(input);
    const record = new Page({
      ...identity(parsed),
      draftVersion: 1,
      status: "draft",
    });
    const section = newSection(record, parsed.content);
    expect(sectionSnapshot(section).payload).toEqual({
      type: "rich_text",
      content,
    });
    expect(summary(record)).toMatchObject({
      version: 1,
      title: "Sample",
      parentId: null,
    });
    expect(summary(record)).not.toHaveProperty("createdBy");
  });
  it.each([
    { slug: "admin", canonicalPath: "/admin" },
    { canonicalPath: "/other" },
    { canonicalPath: "/design-preview", slug: "design-preview" },
    { createdBy: "spoof" },
    { title: { $ne: null } },
    { status: "published" },
    { parentId: "unverified" },
  ])("rejects invalid metadata %#", (patch) => {
    expect(draft.safeParse({ ...input, ...patch }).success).toBe(false);
  });
  it.each([
    { text: "<script>" },
    { text: "onload=run" },
    { text: "javascript:run" },
    { text: "x".repeat(2001) },
    { marks: [{ type: "link" }] },
    { attrs: { style: "color:red" } },
    { type: "iframe" },
  ])("rejects unsafe text runs %#", (patch) => {
    const block = { ...paragraph, content: [{ ...run, ...patch }] };
    expect(
      draft.safeParse({ ...input, content: { ...content, content: [block] } })
        .success,
    ).toBe(false);
  });
  it("requires an explicit positive edit version", () => {
    expect(edit.safeParse(input).success).toBe(false);
    expect(edit.safeParse({ ...input, expectedVersion: 0 }).success).toBe(
      false,
    );
    expect(edit.parse({ ...input, expectedVersion: 1 }).expectedVersion).toBe(
      1,
    );
  });
  it.each([
    { sort: "__proto__" },
    { order: "$gt" },
    { limit: "100000" },
    { page: "0" },
    { page: "1.5" },
    { search: { $regex: "." } },
    { status: "archived" },
    { template: "script" },
  ])("rejects invalid queries %#", (query) => {
    expect(filters.safeParse(query).success).toBe(false);
  });
  it.each(Object.entries(matrix))("checks grants for %s", (role, keys) => {
    const actor: Principal = {
      id: "synthetic",
      permissions: [...keys],
      roles: [role],
      recent: true,
    };
    for (const action of [
      "read",
      "create",
      "edit",
      "publish",
      "unpublish",
    ] as const) {
      const required = {
        read: "pages.read",
        create: "pages.edit",
        edit: "pages.edit",
        publish: "pages.publish",
        unpublish: "pages.publish",
      } as const;
      const check = () => authorize(actor, action);
      if (actor.permissions.includes(required[action]))
        expect(check()).toBe(actor);
      else expect(check).toThrow("Access denied");
    }
  });
  it("rejects absent identities and write-only grants", () => {
    expect(() => authorize(null, "read")).toThrow("Authentication required");
    expect(() =>
      authorize(
        {
          id: "synthetic",
          roles: [],
          permissions: ["pages.edit"],
          recent: true,
        },
        "edit",
      ),
    ).toThrow("Access denied");
  });
  it("maps duplicate keys and hides unexpected transaction errors", async () => {
    const operation = vi.spyOn(mongoose.connection, "transaction");
    try {
      const duplicate = Object.assign(new Error("private"), { code: 11000 });
      for (const [error, statusCode] of [
        [duplicate, 409],
        [new Error("internal"), 503],
      ] as const) {
        operation.mockRejectedValueOnce(error);
        await expect(transaction(async () => null)).rejects.toMatchObject({
          statusCode,
          isOperational: true,
        });
      }
      operation.mockImplementationOnce(async () => missing());
      await expect(transaction(async () => null)).rejects.toMatchObject({
        statusCode: 404,
      });
    } finally {
      operation.mockRestore();
    }
  });
});
