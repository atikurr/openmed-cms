import { randomUUID } from "node:crypto";
import type { ClientSession } from "mongoose";
import {
  getPaginationOptions,
  createPaginationMeta,
} from "../../utils/pagination.js";
import {
  Page,
  PageSection,
  pageInput,
  PageRevision,
  snapshot,
} from "../content/content.model.js";
import { block } from "../content/blocks.js";
import { conflict, missing } from "./policy.js";
import type { Draft, Filters } from "./validation.js";

export type StoredPage = InstanceType<typeof Page>;

export function summary(record: StoredPage) {
  const {
    title,
    slug,
    canonicalPath,
    template,
    status,
    draftVersion,
    parentId,
    publishedAt,
  } = record;
  return {
    id: String(record._id),
    title,
    slug,
    canonicalPath,
    template,
    status,
    version: draftVersion,
    parentId: parentId?.toString() ?? null,
    publishedAt: publishedAt ?? null,
    createdAt: record.get("createdAt") as Date,
    updatedAt: record.get("updatedAt") as Date,
  };
}
export function identity({
  title,
  slug,
  canonicalPath,
  template,
}: Draft | StoredPage) {
  return pageInput.parse({ title, slug, canonicalPath, template });
}
export async function list(input: Filters, session: ClientSession) {
  const { page, skip, limit } = getPaginationOptions(input.page, input.limit);
  const filter = {
    deletedAt: null,
    status: input.status ?? { $ne: "archived" as const },
    ...(input.template ? { template: input.template } : {}),
    ...(input.search
      ? {
          title: {
            $regex: input.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            $options: "i",
          },
        }
      : {}),
  };
  const total = await Page.countDocuments(filter)
    .session(session)
    .maxTimeMS(3000);
  const rows = await Page.find(filter)
    .sort({ [input.sort]: input.order === "asc" ? 1 : -1, _id: 1 })
    .skip(skip)
    .limit(limit)
    .maxTimeMS(3000)
    .session(session);
  return {
    data: rows.map(summary),
    pagination: createPaginationMeta(total, page, limit),
  };
}

export async function load(id: string, session: ClientSession) {
  const page = await Page.findOne({
    _id: id,
    deletedAt: null,
    status: { $in: ["draft", "published"] },
  }).session(session);
  if (!page) missing();
  const parts = await PageSection.find({ pageId: page._id })
    .limit(2)
    .session(session);
  const section = parts[0];
  // Refuse builder layouts rather than overwriting their sections.
  if (
    parts.length !== 1 ||
    !section ||
    section.payload.type !== "rich_text" ||
    !section.enabled
  )
    conflict();
  return { page, section, content: section.payload.content };
}

export function newSection(page: StoredPage, content: Draft["content"]) {
  return new PageSection({
    pageId: page._id,
    blockId: randomUUID(),
    schemaVersion: 1,
    position: 0,
    enabled: true,
    appearance: { align: "left", tone: "default", spacing: 0 },
    visibility: { mobile: true, tablet: true, desktop: true },
    payload: { type: "rich_text", content },
  });
}

export function sectionSnapshot(section: InstanceType<typeof PageSection>) {
  const {
    blockId,
    schemaVersion,
    position,
    enabled,
    payload,
    appearance,
    visibility,
  } = section;
  return block.parse({
    blockId,
    schemaVersion,
    position,
    enabled,
    payload,
    appearance,
    visibility,
  });
}

export async function published(canonicalPath: string, session: ClientSession) {
  const page = await Page.findOne({
    canonicalPath,
    status: "published",
    deletedAt: null,
    publishedAt: { $lte: new Date() },
  }).session(session);
  if (!page?.publishedRevisionId) missing();
  const record = await PageRevision.findOne({
    _id: page.publishedRevisionId,
    pageId: page._id,
    schemaVersion: 1,
  }).session(session);
  const data = snapshot.safeParse(record?.snapshot);
  if (!data.success || data.data.page.canonicalPath !== canonicalPath)
    missing();
  const [part] = data.data.blocks;
  if (
    data.data.blocks.length !== 1 ||
    !part?.enabled ||
    part.payload.type !== "rich_text"
  )
    missing();
  return { ...data.data.page, content: part.payload.content };
}
