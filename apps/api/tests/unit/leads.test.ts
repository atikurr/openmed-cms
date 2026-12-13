import mongoose, { Types } from "mongoose";
import { expect, it } from "vitest";
import {
  Form,
  fields,
  formRecord,
  submissionFor,
} from "../../src/modules/leads/forms.js";
import {
  Consent,
  FollowUp,
  Lead,
  LeadActivity,
  LeadNote,
  Notification,
  leadSummary,
  notificationView,
  statuses,
} from "../../src/modules/leads/lead.model.js";

const id = new Types.ObjectId();
const now = new Date(5000);
const field = {
  fieldId: "5ebb6db9-f865-41e9-b97a-f3859fc919b1",
  name: "email",
  label: "Email",
  type: "email",
  required: true,
  position: 0,
};
const choice = {
  ...field,
  name: "service",
  type: "select",
  position: 1,
  fieldId: field.fieldId.slice(0, -1) + "2",
  options: [
    { label: "A", value: "a" },
    { label: "B", value: "b" },
  ],
};
const form = {
  name: "Sample",
  slug: "sample",
  category: "general_contact",
  fields: [field, choice],
  consent: { noticeVersion: 1, inquiryText: "Example" },
  successMessage: "Received",
  status: "published",
  publishedAt: now,
  createdBy: id,
  updatedBy: id,
  version: 2,
};
const input = submissionFor(formRecord.parse(form));
const answers = { email: "synthetic@example.test", service: "a" };
const request = { formVersion: 2, noticeVersion: 1, inquiry: true, answers };
const lead = {
  reference: "TEST-001",
  status: "new",
  priority: "normal",
  formId: id,
  formVersion: 2,
  contactName: "Example",
  email: answers.email,
  submitted: { definitions: form.fields, values: answers },
  source: "website",
  inquiryConsentId: id,
  lastActivityAt: now,
};
const task = {
  leadId: id,
  assignedTo: id,
  createdBy: id,
  type: "call",
  priority: "high",
  description: "Example",
  openedAt: now,
  dueAt: new Date(7000),
  status: "pending",
};
const consent = {
  leadId: id,
  noticeVersion: 1,
  purpose: "inquiry",
  status: "granted",
  recordedAt: now,
  source: "website",
};
const event = {
  recipientId: id,
  event: "lead_created",
  resourceType: "lead",
  resourceId: id,
  read: false,
  metadata: {},
};

it("accepts a versioned form and locks published copies", async () => {
  await new Form(form).validate();
  await expect(Form.hydrate({ ...form, _id: id }).save()).rejects.toThrow(
    /Restricted/,
  );
  await expect(new Form({ ...form, version: 0 }).validate()).rejects.toThrow();
  expect(() =>
    submissionFor({
      ...formRecord.parse(form),
      status: "draft",
      publishedAt: undefined,
    }),
  ).toThrow();
});
it.each([
  [field, { ...choice, fieldId: field.fieldId }],
  [field, { ...choice, position: 0 }],
  [{ ...field, type: "script" }],
  [{ ...field, name: "roleIds" }],
  [{ ...field, validate: "eval()" }],
  [{ ...choice, options: [choice.options[0], choice.options[0]] }],
  [{ ...choice, options: [] }],
  [{ ...field, name: "quantity", type: "number", min: 10, max: 2 }],
])("rejects invalid field set %#", (...items) => {
  expect(fields.safeParse(items).success).toBe(false);
});

it("validates against trusted options and keeps marketing separate", () => {
  expect(input.parse(request).marketing).toBe(false);
  const withOptIn = submissionFor(
    formRecord.parse({
      ...form,
      consent: { ...form.consent, marketingText: "Optional" },
    }),
  );
  expect(withOptIn.parse({ ...request, marketing: true }).marketing).toBe(true);
  expect(withOptIn.parse(request).marketing).toBe(false);
});
it.each([
  { inquiry: false },
  { marketing: true },
  { formVersion: 3 },
  { noticeVersion: 5 },
  { status: "won" },
  { answers: { service: "a" } },
  { answers: { ...answers, email: "invalid" } },
  { answers: { ...answers, service: "c" } },
  { answers: { ...answers, userId: String(id) } },
])("rejects invalid submissions %#", (patch) =>
  expect(input.safeParse({ ...request, ...patch }).success).toBe(false),
);

it.each([
  ["phone", {}, "+12025550123", "123"],
  ["checkbox", {}, true, false],
  ["text", { maxLength: 3 }, "abc", "abcd"],
  ["textarea", { maxLength: 20 }, "abc", "<script>"],
  ["number", { min: 1, max: 5 }, 3, 7],
  ["date", {}, "2026-01-01", "2026-13-01"],
  ["radio", { options: choice.options }, "a", "z"],
] as const)("checks dynamic %s rules", (type, config, good, bad) => {
  const schema = submissionFor(
    formRecord.parse({
      ...form,
      fields: [{ ...field, type, name: "interest", ...config }],
    }),
  );
  expect(
    schema.safeParse({ ...request, answers: { interest: good } }).success,
  ).toBe(true);
  expect(
    schema.safeParse({ ...request, answers: { interest: bad } }).success,
  ).toBe(false);
});
it("preserves all eight CRM stages", async () => {
  expect(statuses).toEqual([
    "new",
    "contacted",
    "qualified",
    "proposal",
    "negotiation",
    "won",
    "lost",
    "archived",
  ]);
  for (const status of statuses) {
    const archive =
      status === "archived" ? { archivedAt: now, archivedBy: id } : {};
    await new Lead({ ...lead, status, ...archive }).validate();
  }
});
it.each([
  { status: "closed" },
  { status: "archived" },
  { priority: "bad" },
  { assignedTo: "bad" },
  { email: "bad" },
  { phone: "123" },
  { marketingConsentId: id },
  { nextFollowUpAt: new Date(0) },
  { submitted: { ...lead.submitted, values: { ...answers, admin: true } } },
])("rejects invalid lead %#", async (patch) => {
  await expect(new Lead({ ...lead, ...patch }).validate()).rejects.toThrow();
});
it("minimizes summaries, notes and lead queries", async () => {
  const doc = new Lead(lead);
  await doc.validate();
  expect(leadSummary.parse(lead)).toEqual({
    reference: lead.reference,
    status: "new",
    priority: "normal",
  });
  expect(JSON.stringify(doc)).not.toContain(answers.email);
  expect(doc.toObject()).not.toHaveProperty("submitted");
  await expect(Lead.find().lean().exec()).rejects.toThrow(/Restricted/);
  const note = new LeadNote({ leadId: id, authorId: id, content: "Private" });
  await note.validate();
  expect(note.toJSON()).not.toHaveProperty("content");
});
it("limits activity metadata", async () => {
  const activity = {
    leadId: id,
    authorId: id,
    type: "status_changed",
    transition: { from: "new", to: "contacted" },
  };
  await new LeadActivity(activity).validate();
  await expect(
    new LeadActivity({
      ...activity,
      transition: { ...activity.transition, raw: true },
    }).validate(),
  ).rejects.toThrow();
  await expect(
    new LeadActivity({ ...activity, transition: undefined }).validate(),
  ).rejects.toThrow();
});
it("checks task dates without prohibiting late completion", async () => {
  await new FollowUp({
    ...task,
    status: "completed",
    completedAt: new Date(9000),
  }).validate();
  for (const patch of [
    { status: "completed" },
    { status: "bad" },
    { dueAt: new Date(0) },
    { completedAt: now },
    { status: "completed", completedAt: new Date(0) },
  ]) {
    await expect(
      new FollowUp({ ...task, ...patch }).validate(),
    ).rejects.toThrow();
  }
});
it("keeps consent evidence per purpose", async () => {
  await new Consent(consent).validate();
  await new Consent({
    ...consent,
    purpose: "marketing",
    status: "declined",
  }).validate();
  await expect(
    new Consent({
      ...consent,
      status: "withdrawn",
      withdrawnAt: new Date(0),
    }).validate(),
  ).rejects.toThrow();
});
it("restricts notifications to safe display metadata", async () => {
  await new Notification(event).validate();
  expect(notificationView.parse(event)).toEqual({
    event: event.event,
    read: false,
    metadata: {},
  });
  for (const patch of [
    { read: true },
    { resourceType: "follow_up" },
    { metadata: { email: answers.email } },
  ]) {
    await expect(
      new Notification({ ...event, ...patch }).validate(),
    ).rejects.toThrow();
  }
});
it("declares scoped lookup and uniqueness indexes offline", () => {
  expect(Form.schema.indexes()).toContainEqual([
    { slug: 1, version: 1 },
    expect.objectContaining({ unique: true }),
  ]);
  expect(Lead.schema.indexes()).toContainEqual([
    { reference: 1 },
    expect.objectContaining({ unique: true }),
  ]);
  expect(Lead.schema.indexes().map(([keys]) => keys)).toContainEqual({
    assignedTo: 1,
    status: 1,
    nextFollowUpAt: 1,
  });
  for (const model of [
    Form,
    Lead,
    LeadNote,
    LeadActivity,
    FollowUp,
    Consent,
    Notification,
  ]) {
    expect(model.schema.options).toMatchObject({
      autoIndex: false,
      autoCreate: false,
    });
  }
  expect(mongoose.connect).not.toHaveBeenCalled();
});
