import { z } from "zod";

const version = z.int().positive().max(2147483647);

const choice = z.strictObject({
  value: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

  label: z.string().min(1).max(120),
});

const choices = z
  .array(choice)
  .min(2)
  .max(30)
  .refine(
    (items) =>
      new Set(items.map((item) => item.value)).size ===
      items.length,
  );

export const contactConfiguration = z.strictObject({
  formVersion: version,
  noticeVersion: version,
  inquiryText: z.string().min(1).max(1000),
  services: choices,
  countries: choices,
});

export type ContactConfiguration = z.output<
  typeof contactConfiguration
>;

export const contactConfigurationResponse = z.object({
  success: z.literal(true),
  data: contactConfiguration,
});

const submissionInput = z.strictObject({
  formVersion: version,
  noticeVersion: version,
  inquiry: z.literal(true),

  answers: z.strictObject({
    contact_name: z.string().trim().min(1).max(120),

    organization: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .optional(),

    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .pipe(z.email()),

    phone: z
      .string()
      .regex(/^\+[1-9]\d{7,14}$/)
      .optional(),

    country: choice.shape.value.optional(),
    service: choice.shape.value,
    message: z.string().trim().min(1).max(1500),
  }),
});

export type ContactSubmission = z.input<
  typeof submissionInput
>;

const submissionResponse = z.object({
  success: z.literal(true),

  data: z.strictObject({
    reference: z.string().regex(/^[A-Z0-9-]{6,40}$/),
    message: z.string().min(1).max(500),
  }),
});

/* =========================================================
   API FAILURE
========================================================= */

export class ContactFailure extends Error {
  constructor(public readonly status: number) {
    super("Contact request failed.");
  }
}

/* =========================================================
   TRUSTED API BASE
========================================================= */

export function contactApiBase(): string {
  if (typeof window === "undefined") {
    throw new ContactFailure(503);
  }

  if (process.env.NODE_ENV === "development") {
    if (
      window.location.origin !==
      "http://localhost:3000"
    ) {
      throw new ContactFailure(503);
    }

    return "http://localhost:5000/api/v1/";
  }

  if (
    process.env.NODE_ENV === "production" &&
    window.location.protocol === "https:"
  ) {
    return "/api/v1/";
  }

  throw new ContactFailure(503);
}

/* =========================================================
   PUBLIC CONTACT REQUEST
========================================================= */

async function requestContact(
  method: "GET" | "POST",
  body?: ContactSubmission,
  signal?: AbortSignal,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(15000);

  const response = await fetch(
    contactApiBase() + "public/contact",
    {
      method,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",

      signal: signal
        ? AbortSignal.any([signal, timeout])
        : timeout,

      headers: {
        Accept: "application/json",

        ...(body
          ? {
              "Content-Type": "application/json",
            }
          : {}),
      },

      body: body
        ? JSON.stringify(body)
        : undefined,
    },
  );

  if (!response.ok) {
    throw new ContactFailure(response.status);
  }

  try {
    return await response.json();
  } catch {
    throw new ContactFailure(502);
  }
}

/* =========================================================
   LOAD CONFIGURATION
========================================================= */

export async function loadContactConfiguration(
  signal?: AbortSignal,
): Promise<ContactConfiguration> {
  const result = contactConfigurationResponse.safeParse(
    await requestContact("GET", undefined, signal),
  );

  if (!result.success) {
    throw new ContactFailure(502);
  }

  return result.data.data;
}

/* =========================================================
   SUBMIT INQUIRY
========================================================= */

export async function sendContactInquiry(
  input: ContactSubmission,
) {
  const validated = submissionInput.safeParse(input);

  if (!validated.success) {
    throw new ContactFailure(422);
  }

  const result = submissionResponse.safeParse(
    await requestContact("POST", validated.data),
  );

  if (!result.success) {
    throw new ContactFailure(502);
  }

  return result.data.data;
}

/* =========================================================
   SAFE ERROR MESSAGES
========================================================= */

export function contactErrorMessage(
  error: unknown,
): string {
  if (error instanceof ContactFailure) {
    switch (error.status) {
      case 400:
      case 422:
        return "Please check your submitted information.";

      case 403:
        return "This request could not be accepted. Refresh the page and try again.";

      case 409:
        return "The request could not be completed. Please refresh the page.";

      case 429:
        return "Too many submissions. Please try again later.";

      case 503:
        return "The contact service is temporarily unavailable.";
    }
  }

  return "We could not confirm receipt of your inquiry. Please contact us directly by email before submitting again.";
}