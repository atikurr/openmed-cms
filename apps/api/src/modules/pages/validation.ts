import { z } from "zod";
import { PAGINATION_CONSTANTS as limits } from "../../constants/pagination.constants.js";
import { path, richText } from "../content/blocks.js";
import { pageInput, pageRecord } from "../content/content.model.js";
import { idText, text, version } from "../shared/persistence.js";

export const pageParams = z.strictObject({ id: idText });
export const publishedQuery = z.strictObject({ path });
export const change = z.strictObject({ expectedVersion: version });
export const draft = pageInput
  .safeExtend({
    parentId: idText.nullable(),
    content: richText,
  })
  .refine(
    (value) =>
      value.canonicalPath !== "/design-preview" &&
      !value.canonicalPath.startsWith("/design-preview/"),
  );
export const edit = draft.safeExtend(change.shape);

const positive = (max: number) =>
  z
    .string()
    .regex(/^[1-9]\d{0,4}$/)
    .transform(Number)
    .pipe(z.int().max(max));
export const filters = z.strictObject({
  page: positive(limits.MAX_PAGE).default(1),
  limit: positive(limits.MAX_LIMIT).default(10),
  search: text(80).optional(),
  template: pageInput.shape.template.optional(),
  status: pageRecord.shape.status.exclude(["archived"]).optional(),
  sort: z.enum(["updatedAt", "title", "createdAt"]).default("updatedAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export type Filters = z.output<typeof filters>;
export type Draft = z.output<typeof draft>;
export type Command =
  | { action: "create"; input: Draft }
  | { action: "edit"; id: string; input: z.output<typeof edit> }
  | {
      action: "publish" | "unpublish";
      id: string;
      input: z.output<typeof change>;
    };
