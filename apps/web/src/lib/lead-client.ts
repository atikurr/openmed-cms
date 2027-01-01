import { z } from "zod";

import {
  ApiFailure,
  signedOut,
} from "./auth-client";

import {
  contactApiBase,
} from "./public/contact-client";

/* =========================================================
   CRM CONSTANTS
========================================================= */

export const LEAD_PAGE_SIZE = 20;

export const LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
  "archived",
] as const;

export const leadStatus = z.enum(LEAD_STATUSES);

export type LeadStatus = z.output<typeof leadStatus>;

const objectId = z.string().regex(/^[a-f0-9]{24}$/);

const dateTime = z.iso.datetime();

/* =========================================================
   LEAD RESPONSE CONTRACT
========================================================= */

export const leadItem = z.strictObject({
  id: objectId,

  reference: z
    .string()
    .regex(/^[A-Z0-9-]{6,40}$/),

  contactName: z.string().max(120),

  email: z.email().max(254).nullable(),

  phone: z
    .string()
    .regex(/^\+[1-9]\d{7,14}$/)
    .nullable(),

  organization: z.string().max(200).nullable(),

  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),

  status: leadStatus,

  priority: z.enum([
    "low",
    "normal",
    "high",
    "urgent",
  ]),

  source: z.enum([
    "website",
    "referral",
    "manual",
    "campaign",
  ]),

  assignedTo: objectId.nullable(),

  createdAt: dateTime,

  lastActivityAt: dateTime,

  nextFollowUpAt: dateTime.nullable(),
});

export type LeadItem = z.output<typeof leadItem>;

/* =========================================================
   LEAD DETAILS CONTRACT
========================================================= */

const answerValue = z.union([
  z.string().max(2000),
  z.number().finite(),
  z.boolean(),
]);

export const leadDetail = leadItem.extend({
  answers: z.record(
    z.string().max(40),

    answerValue,
  ),

  fields: z
    .array(
      z.strictObject({
        name: z.string().max(40),

        label: z.string().max(120),
      }),
    )
    .max(30),
});

export type LeadDetail = z.output<typeof leadDetail>;

/* =========================================================
   PAGINATION CONTRACT
========================================================= */

const pagination = z.object({
  page: z.int().positive(),

  limit: z.int().positive(),

  total: z.int().nonnegative(),

  totalPages: z.int().nonnegative(),
});

const leadListResponse = z.object({
  success: z.literal(true),

  data: z.array(leadItem).max(50),

  pagination,
});

const leadDetailResponse = z.object({
  success: z.literal(true),

  data: leadDetail,
});

export type LeadListResponse = z.output<
  typeof leadListResponse
>;

/* =========================================================
   APPROVED API REQUEST
========================================================= */

async function request<T>(
  suffix: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  try {
    const timeout = AbortSignal.timeout(15000);

    const requestSignal = signal
      ? AbortSignal.any([signal, timeout])
      : timeout;

    const response = await fetch(
      contactApiBase() + "admin/leads" + suffix,
      {
        method: "GET",

        credentials: "include",

        cache: "no-store",

        redirect: "error",

        referrerPolicy: "no-referrer",

        signal: requestSignal,

        headers: {
          Accept: "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new ApiFailure(response.status);
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch {
      throw new ApiFailure(502);
    }

    const parsed = schema.safeParse(payload);

    if (!parsed.success) {
      throw new ApiFailure(502);
    }

    return parsed.data;
  } catch (error) {
    if (
      error instanceof ApiFailure &&
      error.status === 401
    ) {
      signedOut();
    }

    if (
      signal?.aborted ||
      error instanceof ApiFailure
    ) {
      throw error;
    }

    throw new ApiFailure(503);
  }
}

/* =========================================================
   LIST LEADS
========================================================= */

export async function listLeads(
  page = 1,

  search = "",

  status: LeadStatus | "" = "",

  signal?: AbortSignal,
): Promise<LeadListResponse> {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 1000 ||
    search.trim().length > 100
  ) {
    throw new ApiFailure(400);
  }

  const params = new URLSearchParams({
    page: String(page),

    limit: String(LEAD_PAGE_SIZE),
  });

  if (search.trim()) {
    params.set("search", search.trim());
  }

  if (status) {
    if (!leadStatus.safeParse(status).success) {
      throw new ApiFailure(400);
    }

    params.set("status", status);
  }

  return request(
    "?" + params.toString(),

    leadListResponse,

    signal,
  );
}

/* =========================================================
   GET LEAD DETAILS
========================================================= */

export async function getLead(
  id: string,

  signal?: AbortSignal,
): Promise<LeadDetail> {
  if (!objectId.safeParse(id).success) {
    throw new ApiFailure(400);
  }

  const result = await request(
    "/" + id,

    leadDetailResponse,

    signal,
  );

  return result.data;
}

/* =========================================================
   SAFE ERROR MESSAGES
========================================================= */

export function leadErrorMessage(
  error: unknown,
): string {
  if (error instanceof ApiFailure) {
    switch (error.status) {
      case 400:
      case 422:
        return "Invalid CRM request.";

      case 401:
        return "Your session has expired.";

      case 403:
        return "You do not have permission to access these leads.";

      case 404:
        return "This lead is no longer available.";

      case 429:
        return "Too many requests. Please try again later.";

      case 502:
        return "The CRM service returned an unexpected response.";

      case 503:
        return "The CRM service is temporarily unavailable.";
    }
  }

  return "The request could not be completed.";
}