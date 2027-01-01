import { Types, type ClientSession } from "mongoose";

import { z } from "zod";

import { AppError } from "../../errors/app.error.js";

import { principal } from "../auth/authorization.js";

import { allowed } from "../auth/permissions.js";

import { transaction } from "../pages/service.js";

import {
  id,
  idText,
  text,
} from "../shared/persistence.js";

import {
  email,
  phone,
  submitted,
} from "./forms.js";

import {
  Lead,
  leadSummary,
  statuses,
} from "./lead.model.js";

/* =========================================================
   ADMIN LIST QUERY
========================================================= */

export const adminLeadQuery = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,3}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(1000))
    .default(1),

  limit: z
    .string()
    .regex(/^[1-9]\d{0,1}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(50))
    .default(20),

  status: z.enum(statuses).optional(),

  search: z.string().trim().max(100).optional(),
});

export type AdminLeadQuery = z.output<
  typeof adminLeadQuery
>;

export const adminLeadParams = z.strictObject({
  id: idText,
});

/* =========================================================
   ADMIN LEAD DATA CONTRACT
========================================================= */

const leadRow = z.strictObject({
  _id: id,

  ...leadSummary.shape,

  contactName: text(120),

  email: email.optional(),

  phone: phone.optional(),

  organization: text(200).optional(),

  country: z.string().regex(/^[A-Z]{2}$/).optional(),

  assignedTo: id.optional(),

  source: z.enum([
    "website",
    "referral",
    "manual",
    "campaign",
  ]),

  createdAt: z.date(),

  lastActivityAt: z.date(),
});

const leadDetail = leadRow.extend({
  submitted,
});

type LeadRow = z.output<typeof leadRow>;

/* =========================================================
   ALLOWLISTED DATABASE PROJECTIONS
========================================================= */

const listProjection = {
  _id: 1,
  reference: 1,
  contactName: 1,
  email: 1,
  phone: 1,
  organization: 1,
  country: 1,
  status: 1,
  priority: 1,
  assignedTo: 1,
  source: 1,
  createdAt: 1,
  lastActivityAt: 1,
  nextFollowUpAt: 1,
} as const;

const detailProjection = {
  ...listProjection,
  submitted: 1,
} as const;

/* =========================================================
   AUTHORIZATION AND ASSIGNMENT SCOPE
========================================================= */

async function leadScope(
  token: string,
  session: ClientSession,
): Promise<Record<string, unknown>> {
  const actor = await principal(token, session);

  if (!actor) {
    throw new AppError("Authentication required.", {
      statusCode: 401,
      code: "AUTHENTICATION_REQUIRED",
    });
  }

  const globalAccess =
    actor.roles.includes("super-admin") ||
    actor.roles.includes("sales-manager");

  const actorId = idText.safeParse(actor.id);

  if (
    !actorId.success ||
    !allowed(actor, "leads.read", {
      resource: "leads",
      inScope: true,
      assignedTo: globalAccess
        ? undefined
        : actor.id,
    })
  ) {
    throw new AppError("Access denied.", {
      statusCode: 403,
      code: "INSUFFICIENT_PERMISSIONS",
    });
  }

  if (globalAccess) {
    return {};
  }

  return {
    assignedTo: new Types.ObjectId(actorId.data),
  };
}

/* =========================================================
   SAFE DTO
========================================================= */

function serializeLead(record: LeadRow) {
  return {
    id: record._id.toString(),

    reference: record.reference,

    contactName: record.contactName,

    email: record.email ?? null,

    phone: record.phone ?? null,

    organization: record.organization ?? null,

    country: record.country ?? null,

    status: record.status,

    priority: record.priority,

    source: record.source,

    assignedTo:
      record.assignedTo?.toString() ?? null,

    createdAt: record.createdAt.toISOString(),

    lastActivityAt:
      record.lastActivityAt.toISOString(),

    nextFollowUpAt:
      record.nextFollowUpAt?.toISOString() ?? null,
  };
}

function escapeSearch(value: string): string {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
}

/* =========================================================
   LIST AUTHORIZED LEADS
========================================================= */

export async function listAdminLeads(
  query: AdminLeadQuery,
  token: string,
) {
  return transaction(async (session) => {
    const scope = await leadScope(token, session);

    const filter = {
      ...scope,

      ...(query.status
        ? {
            status: query.status,
          }
        : {}),

      ...(query.search
        ? {
            $or: [
              {
                reference: {
                  $regex: escapeSearch(query.search),
                  $options: "i",
                },
              },
              {
                contactName: {
                  $regex: escapeSearch(query.search),
                  $options: "i",
                },
              },
              {
                organization: {
                  $regex: escapeSearch(query.search),
                  $options: "i",
                },
              },
              {
                email: {
                  $regex: escapeSearch(query.search),
                  $options: "i",
                },
              },
            ],
          }
        : {}),
    };

    const total = await Lead.collection.countDocuments(
      filter,
      {
        session,
        maxTimeMS: 2000,
      },
    );

    const records = await Lead.collection
      .find(filter, {
        session,
        projection: listProjection,
        maxTimeMS: 2000,
      })
      .sort({
        createdAt: -1,
        _id: 1,
      })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray();

    return {
      total,

      rows: records.map((record) =>
        serializeLead(leadRow.parse(record)),
      ),
    };
  });
}

/* =========================================================
   GET AUTHORIZED LEAD DETAILS
========================================================= */

export async function getAdminLead(
  leadId: string,
  token: string,
) {
  return transaction(async (session) => {
    const scope = await leadScope(token, session);

    const validatedId = idText.safeParse(leadId);

    if (!validatedId.success) {
      throw new AppError("Lead not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    const record = await Lead.collection.findOne(
      {
        ...scope,

        _id: new Types.ObjectId(validatedId.data),
      },
      {
        session,
        projection: detailProjection,
        maxTimeMS: 2000,
      },
    );

    if (!record) {
      throw new AppError("Lead not found.", {
        statusCode: 404,
        code: "NOT_FOUND",
      });
    }

    const parsed = leadDetail.parse(record);

    return {
      ...serializeLead(parsed),

      answers: parsed.submitted.values,

      fields: parsed.submitted.definitions.map(
        (field) => ({
          name: field.name,
          label: field.label,
        }),
      ),
    };
  });
}