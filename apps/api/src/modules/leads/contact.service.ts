import { isDeepStrictEqual } from "node:util";

import { randomUUID } from "node:crypto";

import {
  Types,
  type ClientSession,
} from "mongoose";

import { AppError } from "../../errors/app.error.js";

import { principal } from "../auth/authorization.js";

import { AuditLog } from "../auth/history.model.js";

import { allowed } from "../auth/permissions.js";

import { transaction } from "../pages/service.js";

import {
  Form,
  formInput,
  formRecord,
  submissionFor,
} from "./forms.js";

import { Consent, Lead } from "./lead.model.js";

import {
  CONTACT_FORM_SLUG,
  CONTACT_FORM_VERSION,
  contactFormDefinition,
  contactSubmission,
  contactServices,
  contactCountries,
} from "./contact.contract.js";

/* =========================================================
   SAFE ERRORS
========================================================= */

function unavailable(): never {
  throw new AppError("Contact form is unavailable.", {
    statusCode: 503,
    code: "SERVICE_UNAVAILABLE",
    isOperational: true,
  });
}

function invalid(): never {
  throw new AppError("Invalid contact submission.", {
    statusCode: 422,
    code: "VALIDATION_ERROR",
  });
}

function forbidden(): never {
  throw new AppError("Access denied.", {
    statusCode: 403,
    code: "INSUFFICIENT_PERMISSIONS",
  });
}

/* =========================================================
   APPROVED FORM PROJECTION
========================================================= */

const formProjection = {
  _id: 1,
  name: 1,
  slug: 1,
  category: 1,
  fields: 1,
  consent: 1,
  successMessage: 1,
  version: 1,
  status: 1,
  publishedAt: 1,
  createdBy: 1,
  updatedBy: 1,
} as const;

/* =========================================================
   LOAD PUBLISHED CONTACT FORM
========================================================= */

async function loadContactForm(session: ClientSession) {
  const record = await Form.collection.findOne(
    {
      slug: CONTACT_FORM_SLUG,
      status: "published",
    },
    {
      session,
      projection: formProjection,
      sort: {
        version: -1,
      },
      maxTimeMS: 2000,
    },
  );

  if (!record) {
    unavailable();
  }

  const { _id, ...value } = record;

  const parsed = formRecord.safeParse(value);

  if (!parsed.success) {
    unavailable();
  }

  const form = parsed.data;

  if (
    form.version !== CONTACT_FORM_VERSION ||
    !form.publishedAt ||
    form.publishedAt.getTime() > Date.now()
  ) {
    unavailable();
  }

  const definition = formInput.parse({
    name: form.name,
    slug: form.slug,
    category: form.category,
    fields: form.fields,
    consent: form.consent,
    successMessage: form.successMessage,
  });

  if (
    !isDeepStrictEqual(
      definition,
      contactFormDefinition,
    )
  ) {
    unavailable();
  }

  return {
    id: _id,
    form,
  };
}

/* =========================================================
   PUBLIC CONTACT FORM CONFIGURATION
========================================================= */

async function contactConfiguration(
  session: ClientSession,
) {
  const { form } = await loadContactForm(session);

  return {
    formVersion: form.version,
    noticeVersion: form.consent.noticeVersion,
    inquiryText: form.consent.inquiryText,
    services: contactServices,
    countries: contactCountries,
  };
}

export async function getPublicContactForm() {
  return transaction(contactConfiguration);
}

/* =========================================================
   INITIALIZE CONTACT FORM

   Requires authorized, recently authenticated administrator.
========================================================= */

export async function initializeContactForm(
  token: string,
  requestId: string,
) {
  return transaction(async (session) => {
    const actor = await principal(token, session);

    if (
      !actor ||
      !actor.recent ||
      !/^[a-f0-9]{24}$/.test(actor.id) ||
      !allowed(actor, "forms.manage", {
        resource: "forms",
        inScope: true,
      })
    ) {
      forbidden();
    }

    const actorId = new Types.ObjectId(actor.id);

    const existing = await Form.collection.findOne(
      {
        slug: CONTACT_FORM_SLUG,
      },
      {
        session,
        projection: {
          _id: 1,
        },
        maxTimeMS: 2000,
      },
    );

    // Never overwrite an existing published form.
    if (existing) {
      return contactConfiguration(session);
    }

    const form = new Form({
      ...contactFormDefinition,

      version: CONTACT_FORM_VERSION,

      status: "published",

      publishedAt: new Date(),

      createdBy: actorId,

      updatedBy: actorId,
    });

    await form.save({ session });

    await new AuditLog({
      actorId,

      action: "forms.manage",

      resourceType: "forms",

      resourceId: form._id,

      requestId,

      outcome: "success",

      metadata: {
        channel: "admin",
      },
    }).save({ session });

    return contactConfiguration(session);
  });
}

/* =========================================================
   CREATE WEBSITE INQUIRY
========================================================= */

export async function submitContact(raw: unknown) {
  const input = contactSubmission.safeParse(raw);

  if (!input.success) {
    invalid();
  }

  return transaction(async (session) => {
    const { id: formId, form } =
      await loadContactForm(session);

    const verified = submissionFor(form).safeParse(
      input.data,
    );

    if (!verified.success) {
      invalid();
    }

    const answers = input.data.answers;

    const now = new Date();

    const leadId = new Types.ObjectId();

    const inquiryConsentId = new Types.ObjectId();

    const reference =
      "OM-" +
      randomUUID()
        .replace(/-/g, "")
        .toUpperCase();

    /* -----------------------------------------------------
       RECORD INQUIRY CONSENT
    ----------------------------------------------------- */

    await new Consent({
      _id: inquiryConsentId,

      leadId,

      noticeVersion: form.consent.noticeVersion,

      purpose: "inquiry",

      status: "granted",

      recordedAt: now,

      source: "website",
    }).save({ session });

    /* -----------------------------------------------------
       CREATE LEAD
    ----------------------------------------------------- */

    await new Lead({
      _id: leadId,

      reference,

      formId,

      formVersion: form.version,

      contactName: answers.contact_name,

      email: answers.email,

      phone: answers.phone,

      organization: answers.organization,

      country:
        answers.country &&
        answers.country !== "other"
          ? answers.country.toUpperCase()
          : undefined,

      submitted: {
        definitions: form.fields,
        values: verified.data.answers,
      },

      source: "website",

      status: "new",

      priority: "normal",

      inquiryConsentId,

      lastActivityAt: now,
    }).save({ session });

    /* -----------------------------------------------------
       RETURN ONLY PUBLIC ACKNOWLEDGEMENT
    ----------------------------------------------------- */

    return {
      reference,

      message: form.successMessage,
    };
  });
}