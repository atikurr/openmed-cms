import mongoose, { Types, type ClientSession } from "mongoose";
import { AppError } from "../../errors/app.error.js";
import { principal } from "../auth/authorization.js";
import { AuditLog } from "../auth/history.model.js";
import { lockAccount } from "../auth/session.repository.js";
import { Page, PageRevision } from "../content/content.model.js";
import { authorize, conflict } from "./policy.js";
import {
  identity,
  load,
  newSection,
  sectionSnapshot,
  summary,
  type StoredPage,
} from "./repository.js";
import type { Command } from "./validation.js";

export async function transaction<T>(
  operation: (session: ClientSession) => Promise<T>,
) {
  try {
    return await mongoose.connection.transaction(operation, {
      readPreference: "primary",
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (
      error instanceof mongoose.Error.VersionError ||
      (error instanceof Error && "code" in error && error.code === 11000)
    )
      conflict();
    throw new AppError("Page operation unavailable.", {
      statusCode: 503,
      code: "SERVICE_UNAVAILABLE",
      isOperational: true,
    });
  }
}

// A strict path prefix bounds the tree and makes cycles impossible. Lock
// ancestors against a concurrent path change while linking a new child.
async function hierarchy(page: StoredPage, session: ClientSession) {
  let node = page;
  const visited = new Set<string>([String(page._id)]);
  while (node.parentId) {
    const id = String(node.parentId);
    if (visited.has(id) || visited.size >= 8 || node.canonicalPath === "/")
      conflict();
    visited.add(id);
    const parent = await Page.findOne({
      _id: node.parentId,
      deletedAt: null,
      status: { $in: ["draft", "published"] },
    }).session(session);
    if (!parent) conflict();
    const base = parent.canonicalPath === "/" ? "" : parent.canonicalPath;
    if (node.canonicalPath !== base + "/" + node.slug) conflict();
    parent.increment();
    await parent.save({ session });
    node = parent;
  }
  if (node.canonicalPath !== "/" && node.canonicalPath !== "/" + node.slug)
    conflict();
}

async function apply(
  command: Command,
  actorId: Types.ObjectId,
  session: ClientSession,
) {
  if (command.action === "create") {
    const input = command.input;
    const page = new Page({
      ...identity(input),
      parentId: input.parentId ?? undefined,
      createdBy: actorId,
      updatedBy: actorId,
      status: "draft",
      draftVersion: 1,
      sortOrder: 0,
    });
    await hierarchy(page, session);
    await page.save({ session });
    await newSection(page, input.content).save({ session });
    return page;
  }
  const { page, section } = await load(command.id, session);
  if (page.draftVersion !== command.input.expectedVersion) conflict();
  if (command.action === "edit") {
    const input = command.input;
    if (
      input.canonicalPath !== page.canonicalPath &&
      (page.publishedRevisionId ||
        (await Page.exists({ parentId: page._id }).session(session)))
    )
      conflict();
    page.set({ ...identity(input), parentId: input.parentId ?? undefined });
    await hierarchy(page, session);
    section.set("payload", { type: "rich_text", content: input.content });
    await section.save({ session });
  } else if (command.action === "publish") {
    await hierarchy(page, session);
    const revision = await new PageRevision({
      pageId: page._id,
      revisionNumber: page.draftVersion,
      schemaVersion: 1,
      snapshot: { page: identity(page), blocks: [sectionSnapshot(section)] },
      createdBy: actorId,
      summary: "Published page",
    }).save({ session });
    page.publishedRevisionId = revision._id;
    page.publishedAt = new Date();
    page.status = "published";
  } else {
    if (!page.publishedRevisionId) conflict();
    page.set({
      publishedRevisionId: undefined,
      publishedAt: undefined,
      status: "draft",
    });
  }
  page.updatedBy = actorId;
  page.draftVersion++;
  return page.save({ session });
}

export function execute(command: Command, token: string, requestId: string) {
  return transaction(async (session) => {
    const actor = authorize(await principal(token, session), command.action);
    const actorId = new Types.ObjectId(actor.id);
    await lockAccount(actorId, session);
    const page = await apply(command, actorId, session);
    await new AuditLog({
      action: "pages." + command.action,
      resourceType: "pages",
      resourceId: page._id,
      actorId,
      requestId,
      outcome: "success",
      metadata: { channel: "admin" },
    }).save({ session });
    return summary(page);
  });
}
