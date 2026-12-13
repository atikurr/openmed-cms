import { Schema } from "mongoose";
import { z } from "zod";

import {
  id,
  persistence,
  ref,
  structured,
  text,
  version,
} from "../shared/persistence.js";

import { email, phone, submitted } from "./forms.js";

export const statuses = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
  "archived",
] as const;

const status = z.enum(statuses);
const priority = z.enum(["low", "normal", "high", "urgent"]);
const source = z.enum(["website", "referral", "manual", "campaign"]);
const reference = z.string().regex(/^[A-Z0-9-]{6,40}$/);

export const leadSummary = z.object({
  reference,
  status,
  priority,
  nextFollowUpAt: z.date().optional(),
});
export type LeadSummary = z.output<typeof leadSummary>;

const lead = z
  .strictObject({
    ...leadSummary.shape,
    formId: id,
    formVersion: version,
    contactName: text(120),
    email: email.optional(),
    phone: phone.optional(),
    organization: text(200).optional(),
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    serviceId: id.optional(),
    submitted,
    source,
    assignedTo: id.optional(),
    inquiryConsentId: id,
    marketingConsentId: id.optional(),
    lastActivityAt: z.date(),
    archivedAt: z.date().optional(),
    archivedBy: id.optional(),
    submissionDigest: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .refine(
    (record) =>
      Boolean(record.email || record.phone) &&
      (record.status === "archived") === Boolean(record.archivedAt) &&
      Boolean(record.archivedAt) === Boolean(record.archivedBy) &&
      !record.inquiryConsentId.equals(record.marketingConsentId) &&
      (!record.nextFollowUpAt ||
        record.nextFollowUpAt >= record.lastActivityAt),
  );

export const Lead = persistence(
  "Lead",
  "leads",
  lead,
  {
    formId: ref("Form"),
    formVersion: Number,
    reference: String,
    contactName: String,
    email: { type: String, trim: true, lowercase: true },
    phone: String,
    organization: String,
    country: String,
    serviceId: ref("Service"),
    submitted: structured(submitted),
    source: String,
    status: String,
    priority: String,
    assignedTo: ref("User"),
    inquiryConsentId: ref("Consent"),
    marketingConsentId: ref("Consent"),
    lastActivityAt: Date,
    nextFollowUpAt: Date,
    archivedAt: Date,
    archivedBy: ref("User"),
    submissionDigest: String,
  },
  {
    privateFields: [
      "contactName",
      "email",
      "phone",
      "organization",
      "country",
      "submitted",
      "submissionDigest",
    ],
    indexes: [
      [{ reference: 1 }, { unique: true }],
      [{ assignedTo: 1, status: 1, nextFollowUpAt: 1 }],
      [{ formId: 1, createdAt: -1 }],
      [
        { submissionDigest: 1, createdAt: -1 },
        { partialFilterExpression: { submissionDigest: { $type: "string" } } },
      ],
    ],
  },
);

const leadId = ref("Lead");
const user = ref("User");
export const noteInput = z.strictObject({ content: text(3000) });

export const LeadNote = persistence(
  "LeadNote",
  "leadNotes",
  noteInput.extend({
    leadId: id,
    authorId: id,
    editedBy: id.optional(),
  }),
  { leadId, authorId: user, editedBy: user, content: String },
  { privateFields: ["content"], indexes: [[{ leadId: 1, createdAt: -1 }]] },
);

const transition = z
  .strictObject({ from: status, to: status })
  .refine((change) => change.from !== change.to);

const activity = z
  .strictObject({
    leadId: id,
    authorId: id,
    type: z.enum([
      "created",
      "assigned",
      "status_changed",
      "note",
      "follow_up",
      "consent",
    ]),
    transition: transition.optional(),
  })
  .refine(
    (event) => (event.type === "status_changed") === Boolean(event.transition),
  );

export const LeadActivity = persistence(
  "LeadActivity",
  "leadActivities",
  activity,
  {
    leadId,
    authorId: user,
    type: String,
    transition: structured(transition),
  },
  { frozen: true, indexes: [[{ leadId: 1, createdAt: -1 }]] },
);

export const taskInput = z.strictObject({
  type: z.enum(["call", "email", "meeting", "review"]),
  priority,
  dueAt: z.date(),
  description: text(1000),
});

const task = taskInput
  .extend({
    leadId: id,
    assignedTo: id,
    createdBy: id,
    openedAt: z.date(),
    status: z.enum(["pending", "completed", "cancelled"]),
    completedAt: z.date().optional(),
  })
  .refine(
    (task) =>
      task.dueAt >= task.openedAt &&
      (task.status === "completed") === Boolean(task.completedAt) &&
      (!task.completedAt || task.completedAt >= task.openedAt),
  );

export const FollowUp = persistence(
  "FollowUp",
  "followUps",
  task,
  {
    leadId,
    assignedTo: user,
    createdBy: user,
    type: String,
    priority: String,
    description: String,
    openedAt: Date,
    dueAt: Date,
    status: String,
    completedAt: Date,
  },
  {
    privateFields: ["description"],
    indexes: [
      [{ assignedTo: 1, status: 1, dueAt: 1 }],
      [{ leadId: 1, dueAt: 1 }],
    ],
  },
);

const consent = z
  .strictObject({
    leadId: id,
    noticeVersion: version,
    purpose: z.enum(["inquiry", "marketing"]),
    status: z.enum(["granted", "declined", "withdrawn"]),
    recordedAt: z.date(),
    withdrawnAt: z.date().optional(),
    source,
  })
  .refine(
    (decision) =>
      (decision.status === "withdrawn") === Boolean(decision.withdrawnAt) &&
      (!decision.withdrawnAt || decision.withdrawnAt >= decision.recordedAt),
  );

export const Consent = persistence(
  "Consent",
  "consents",
  consent,
  {
    leadId,
    noticeVersion: Number,
    purpose: String,
    status: String,
    recordedAt: Date,
    withdrawnAt: Date,
    source: String,
  },
  { frozen: true, indexes: [[{ leadId: 1, purpose: 1, recordedAt: -1 }]] },
);

const metadata = z.strictObject({
  priority: priority.optional(),
  status: status.optional(),
});

export const notificationView = z.object({
  event: z.enum(["lead_created", "lead_assigned", "follow_up_due"]),
  read: z.boolean(),
  metadata,
});
export type NotificationView = z.output<typeof notificationView>;

const notification = z
  .strictObject({
    ...notificationView.shape,
    recipientId: id,
    resourceType: z.enum(["lead", "follow_up"]),
    resourceId: id,
    readAt: z.date().optional(),
  })
  .refine(
    (event) =>
      event.read === Boolean(event.readAt) &&
      (event.event === "follow_up_due") ===
        (event.resourceType === "follow_up"),
  );

export const Notification = persistence(
  "Notification",
  "notifications",
  notification,
  {
    recipientId: user,
    event: String,
    resourceType: String,
    resourceId: Schema.Types.ObjectId,
    read: Boolean,
    readAt: Date,
    metadata: structured(metadata),
  },
  { indexes: [[{ recipientId: 1, read: 1, createdAt: -1 }]] },
);
