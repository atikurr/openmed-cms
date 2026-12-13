import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";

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

const emailField = {
  fieldId: "5ebb6db9-f865-41e9-b97a-f3859fc919b1",
  name: "email",
  label: "Email",
  type: "email",
  required: true,
  position: 0,
};

const serviceField = {
  ...emailField,
  name: "service",
  type: "select",
  position: 1,
  fieldId: emailField.fieldId.slice(0, -1) + "2",
  options: [
    { label: "A", value: "a" },
    { label: "B", value: "b" },
  ],
};

const form = {
  name: "Sample",
  slug: "sample",
  category: "general_contact",
  fields: [emailField, serviceField],
  consent: { noticeVersion: 1, inquiryText: "Example" },
  successMessage: "Received",
  status: "published",
  publishedAt: now,
  createdBy: id,
  updatedBy: id,
  version: 2,
};

const submissionSchema = submissionFor(formRecord.parse(form));
const answers = { email: "synthetic@example.test", service: "a" };
const validSubmission = {
  formVersion: 2,
  noticeVersion: 1,
  inquiry: true,
  answers,
};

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

const notificationFixture = {
  recipientId: id,
  event: "lead_created",
  resourceType: "lead",
  resourceId: id,
  read: false,
  metadata: {},
};

describe("Form definitions and versioned submissions", () => {
  it("accepts a versioned form and locks published copies", async () => {
    await new Form(form).validate();
    await expect(Form.hydrate({ ...form, _id: id }).save()).rejects.toThrow(
      /Restricted/,
    );
    await expect(
      new Form({ ...form, version: 0 }).validate(),
    ).rejects.toThrow();
    expect(() =>
      submissionFor({
        ...formRecord.parse(form),
        status: "draft",
        publishedAt: undefined,
      }),
    ).toThrow();
  });

  const invalidFieldSets = [
    [emailField, { ...serviceField, fieldId: emailField.fieldId }],
    [emailField, { ...serviceField, position: 0 }],
    [{ ...emailField, type: "script" }],
    [{ ...emailField, name: "roleIds" }],
    [{ ...emailField, validate: "eval()" }],
    [
      {
        ...serviceField,
        options: [serviceField.options[0], serviceField.options[0]],
      },
    ],
    [{ ...serviceField, options: [] }],
    [{ ...emailField, name: "quantity", type: "number", min: 10, max: 2 }],
  ];

  it.each(invalidFieldSets)("rejects invalid field set %#", (...items) => {
    expect(fields.safeParse(items).success).toBe(false);
  });

  it("validates against trusted options and keeps marketing separate", () => {
    expect(submissionSchema.parse(validSubmission).marketing).toBe(false);
    const withOptIn = submissionFor(
      formRecord.parse({
        ...form,
        consent: { ...form.consent, marketingText: "Optional" },
      }),
    );
    expect(
      withOptIn.parse({ ...validSubmission, marketing: true }).marketing,
    ).toBe(true);
    expect(withOptIn.parse(validSubmission).marketing).toBe(false);
  });

  const invalidSubmissions = [
    { inquiry: false },
    { marketing: true },
    { formVersion: 3 },
    { noticeVersion: 5 },
    { status: "won" },
    { answers: { service: "a" } },
    { answers: { ...answers, email: "invalid" } },
    { answers: { ...answers, service: "c" } },
    { answers: { ...answers, userId: String(id) } },
  ];

  it.each(invalidSubmissions)("rejects invalid submissions %#", (patch) =>
    expect(
      submissionSchema.safeParse({ ...validSubmission, ...patch }).success,
    ).toBe(false),
  );

  const fieldValidationCases = [
    ["phone", {}, "+12025550123", "123"],
    ["checkbox", {}, true, false],
    ["text", { maxLength: 3 }, "abc", "abcd"],
    ["textarea", { maxLength: 20 }, "abc", "<script>"],
    ["number", { min: 1, max: 5 }, 3, 7],
    ["date", {}, "2026-01-01", "2026-13-01"],
    ["radio", { options: serviceField.options }, "a", "z"],
  ] as const;

  it.each(fieldValidationCases)(
    "checks dynamic %s rules",
    (type, config, good, bad) => {
      const schema = submissionFor(
        formRecord.parse({
          ...form,
          fields: [{ ...emailField, type, name: "interest", ...config }],
        }),
      );
      expect(
        schema.safeParse({ ...validSubmission, answers: { interest: good } })
          .success,
      ).toBe(true);
      expect(
        schema.safeParse({ ...validSubmission, answers: { interest: bad } })
          .success,
      ).toBe(false);
    },
  );
});

describe("Lead pipeline and privacy", () => {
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

  const invalidLeadCases = [
    { status: "closed" },
    { status: "archived" },
    { priority: "bad" },
    { assignedTo: "bad" },
    { email: "bad" },
    { phone: "123" },
    { marketingConsentId: id },
    { nextFollowUpAt: new Date(0) },
    { submitted: { ...lead.submitted, values: { ...answers, admin: true } } },
  ];

  it.each(invalidLeadCases)("rejects invalid lead %#", async (patch) => {
    const invalidLead = new Lead({
      ...lead,
      ...patch,
    });

    await expect(invalidLead.validate()).rejects.toThrow();
  });

  it("minimizes summaries, notes and lead queries", async () => {
    const customerLead = new Lead(lead);
    await customerLead.validate();
    expect(leadSummary.parse(lead)).toEqual({
      reference: lead.reference,
      status: "new",
      priority: "normal",
    });
    expect(JSON.stringify(customerLead)).not.toContain(answers.email);
    expect(customerLead.toObject()).not.toHaveProperty("submitted");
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
});

describe("Follow-ups, consent and notifications", () => {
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
      const invalidFollowUp = new FollowUp({
        ...task,
        ...patch,
      });

      await expect(invalidFollowUp.validate()).rejects.toThrow();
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
    await new Notification(notificationFixture).validate();
    expect(notificationView.parse(notificationFixture)).toEqual({
      event: notificationFixture.event,
      read: false,
      metadata: {},
    });
    for (const patch of [
      { read: true },
      { resourceType: "follow_up" },
      { metadata: { email: answers.email } },
    ]) {
      const invalidNotification = new Notification({
        ...notificationFixture,
        ...patch,
      });

      await expect(invalidNotification.validate()).rejects.toThrow();
    }
  });
});

describe("Index declarations", () => {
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
});
