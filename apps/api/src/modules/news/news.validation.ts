
import { z } from "zod";

import {
  filters,
} from "../pages/validation.js";

import {
  idText,
} from "../shared/persistence.js";

import {
  contentVersionSchema,
} from "../content/access.model.js";

import {
  newsDraftInput,
  newsRecord,
} from "./news.model.js";

/* =========================================================
   NEWS ROUTE PARAMETERS
========================================================= */

export const newsParams = z.strictObject({
  id: idText,
});

/* =========================================================
   NEWS STATUS
========================================================= */

export const newsStatus = newsRecord.shape.status;

/* =========================================================
   OPTIMISTIC CONCURRENCY
========================================================= */

export const newsVersion = z.strictObject({
  expectedVersion: z.int().nonnegative(),
});

/* =========================================================
   NEWS LIST FILTERS
========================================================= */

export const newsFilters = filters
  .omit({
    template: true,
    status: true,
    sort: true,
  })
  .extend({
    status: newsStatus.optional(),

    sort: z
      .enum([
        "createdAt",
        "updatedAt",
        "publishedAt",
        "title",
      ])
      .default("updatedAt"),
  });

/* =========================================================
   CREATE NEWS
========================================================= */

export const createNewsInput =
  newsDraftInput;

/* =========================================================
   UPDATE NEWS
========================================================= */

export const updateNewsInput =
  newsDraftInput.extend({
    ...newsVersion.shape,

    featuredMediaId: idText
      .nullable()
      .optional(),
  });

/* =========================================================
   ASSIGN EDITOR
========================================================= */

export const assignNewsInput =
  newsVersion.extend({
    assignedTo: idText,
  });

/* =========================================================
   INITIALIZE LEGACY REVISION
========================================================= */

export const initializeNewsInput =
  newsVersion;

/* =========================================================
   APPROVE NEWS
========================================================= */

export const approveNewsInput =
  newsVersion.extend({
    expectedContentVersion:
      contentVersionSchema,
  });

/* =========================================================
   NEWS EMBARGO
========================================================= */

export const newsEmbargoInput =
  newsVersion.extend({
    embargoUntil: z.iso
      .datetime()
      .nullable(),
  });

/* =========================================================
   MANUAL NEWS PUBLICATION
========================================================= */

export const publishNewsInput =
  newsVersion.extend({
    expiresAt: z.iso
      .datetime()
      .nullable()
      .optional(),
  });

/* =========================================================
   LEGACY SCHEDULE RECOVERY

   Existing scheduled articles can be returned to draft.
   New scheduling requests are not supported.
========================================================= */

export const cancelNewsScheduleInput =
  newsVersion;

/* =========================================================
   UNPUBLISH NEWS
========================================================= */

export const unpublishNewsInput =
  newsVersion;

/* =========================================================
   SOFT DELETE NEWS
========================================================= */

export const deleteNewsInput =
  newsVersion;

/* =========================================================
   WORKFLOW ACTIONS
========================================================= */

export const newsWorkflowAction = z.enum([
  "assign",
  "initialize_revision",
  "approve",
  "set_embargo",
  "publish",
  "cancel_schedule",
  "unpublish",
  "delete",
]);

/* =========================================================
   TYPESCRIPT TYPES
========================================================= */

export type NewsParams =
  z.output<typeof newsParams>;

export type NewsStatus =
  z.output<typeof newsStatus>;

export type NewsFilters =
  z.output<typeof newsFilters>;

export type CreateNewsInput =
  z.output<typeof createNewsInput>;

export type UpdateNewsInput =
  z.output<typeof updateNewsInput>;

export type AssignNewsInput =
  z.output<typeof assignNewsInput>;

export type InitializeNewsInput =
  z.output<typeof initializeNewsInput>;

export type ApproveNewsInput =
  z.output<typeof approveNewsInput>;

export type NewsEmbargoInput =
  z.output<typeof newsEmbargoInput>;

export type PublishNewsInput =
  z.output<typeof publishNewsInput>;

export type CancelNewsScheduleInput =
  z.output<typeof cancelNewsScheduleInput>;

export type UnpublishNewsInput =
  z.output<typeof unpublishNewsInput>;

export type DeleteNewsInput =
  z.output<typeof deleteNewsInput>;

export type NewsWorkflowAction =
  z.output<typeof newsWorkflowAction>;
