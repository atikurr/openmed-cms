import { z } from "zod";

import { account, bootstrap } from "./contracts";

/* =========================================================
   AUTHENTICATION PATHS
========================================================= */

type Path =
  | "csrf"
  | "login"
  | "me"
  | "refresh"
  | "mfa/enroll"
  | "mfa/totp"
  | "mfa/recovery"
  | "mfa/regenerate"
  | "logout"
  | "logout-all"
  | "sessions"
  | `sessions/${string}`;

/* =========================================================
   API ERROR
========================================================= */

export class ApiFailure extends Error {
  constructor(public status: number) {
    super("Request failed");
  }
}

/* =========================================================
   TRUSTED API BASE URL
========================================================= */

function apiBaseUrl(): string {
  if (typeof window === "undefined") {
    throw new ApiFailure(503);
  }

  if (process.env.NODE_ENV === "development") {
    if (window.location.origin !== "http://localhost:3000") {
      throw new ApiFailure(503);
    }

    return "http://localhost:5000/api/v1/";
  }

  if (process.env.NODE_ENV === "production") {
    if (window.location.protocol !== "https:") {
      throw new ApiFailure(503);
    }

    return "/api/v1/";
  }

  throw new ApiFailure(503);
}

/* =========================================================
   SHARED JSON TRANSPORT
========================================================= */

async function request(
  path: string,
  method: string,
  body?: object,
  csrf?: string,
) {
  const response = await fetch(apiBaseUrl() + path, {
    method,

    credentials: "include",

    cache: "no-store",

    redirect: "error",

    referrerPolicy: "no-referrer",

    signal: AbortSignal.timeout(15000),

    headers: {
      Accept: "application/json",

      ...(body
        ? {
            "Content-Type": "application/json",
          }
        : {}),

      ...(csrf
        ? {
            "X-CSRF-Token": csrf,
          }
        : {}),
    },

    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new ApiFailure(response.status);
  }

  return response;
}

/* =========================================================
   AUTHENTICATION REQUEST
========================================================= */

export async function authRequest<T>(
  path: Path,
  schema: z.ZodType<T>,
  body?: object,
  csrf?: string,
) {
  const remove = path.startsWith("sessions/");

  if (remove && !/^sessions\/[a-f0-9]{24}$/.test(path)) {
    throw new ApiFailure(400);
  }

  const response = await request(
    "auth/" + path,
    remove ? "DELETE" : body ? "POST" : "GET",
    body,
    csrf,
  );

  const result = z
    .object({
      success: z.literal(true),
      data: schema,
    })
    .safeParse(await response.json());

  if (!result.success) {
    throw new ApiFailure(502);
  }

  return result.data.data;
}

/* =========================================================
   CSRF TOKEN
========================================================= */

export async function csrfToken() {
  return (await authRequest("csrf", bootstrap)).csrfToken;
}

/* =========================================================
   SESSION RENEWAL
========================================================= */

let pendingRefresh:
  | Promise<z.infer<typeof account>>
  | undefined;

export function refreshSession() {
  if (pendingRefresh) {
    return pendingRefresh;
  }

  pendingRefresh = (async () => {
    const csrf = await csrfToken();

    return authRequest(
      "refresh",
      account,
      {},
      csrf,
    );
  })().finally(() => {
    pendingRefresh = undefined;
  });

  return pendingRefresh;
}

/* =========================================================
   SESSION VALIDATION
========================================================= */

export function validateSession() {
  return authRequest("me", account);
}

/* =========================================================
   CROSS-TAB SESSION SYNCHRONIZATION
========================================================= */

let tab: string | undefined;

export function tabId() {
  return (tab ??= crypto.randomUUID());
}

export function announceChange() {
  const channel = new BroadcastChannel("openmed-auth");

  channel.postMessage(tabId());

  channel.close();
}

export function signedOut() {
  announceChange();

  location.replace("/admin/login");
}

/* =========================================================
   ADMIN CONTENT API
========================================================= */

export async function contentRequest(
  path: string,
  method = "GET",
  body?: object,
) {
  if (
    !/^(dashboard\/summary|catalog\/(services|technologies|market-access|packages|posts|case-studies|training-programs)(?:\/[0-9a-f]{24}(?:\/(?:publish|unpublish|approve|review))?)?(?:\?[\w%+._=&*-]+)?)$/.test(
      path,
    )
  ) {
    throw new ApiFailure(400);
  }

  if (!["GET", "POST", "PATCH"].includes(method)) {
    throw new ApiFailure(400);
  }

  try {
    const response = await request(
      "admin/" + path,
      method,
      body,
      method === "GET" ? undefined : await csrfToken(),
    );

    const result = z
      .object({
        success: z.literal(true),

        data: z.unknown(),

        pagination: z
          .object({
            total: z.int(),
          })
          .optional(),
      })
      .parse(await response.json());

    if (method !== "GET") {
      window.dispatchEvent(new Event("content-change"));
    }

    return result;
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) {
      signedOut();
    }

    throw error;
  }
}

/* =========================================================
   ADMIN PAGE API
========================================================= */

export async function pageRequest(
  suffix: string,
  method: "POST" | "GET" | "PATCH" = "GET",
  body?: object,
) {
  if (
    !/^(?:\?[a-zA-Z0-9%+._=&*-]+|\/[a-f0-9]{24}(?:\/(?:publish|unpublish))?)?$/.test(
      suffix,
    )
  ) {
    throw new ApiFailure(400);
  }

  try {
    const csrf =
      method === "GET" ? undefined : await csrfToken();

    const response = await request(
      "admin/pages" + suffix,
      method,
      body,
      csrf,
    );

    if (method !== "GET") {
      window.dispatchEvent(new Event("content-change"));
    }

    return (await response.json()) as unknown;
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) {
      signedOut();
    }

    throw error;
  }
}

/* =========================================================
   MEDIA UPLOAD LIMITS
========================================================= */

const MEDIA_MAX_BYTES = 2 * 1024 * 1024;

const MEDIA_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/* =========================================================
   ADMIN MEDIA API
========================================================= */

export async function mediaRequest(
  suffix: string,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: object,
): Promise<unknown> {
  const reading =
    method === "GET" &&
    /^(?:\/pending)?(?:\?[\w%+._=&*-]+)?$/.test(suffix);

  const uploading =
    method === "POST" &&
    suffix === "/upload";

  const updating =
    method === "PATCH" &&
    /^\/[a-f0-9]{24}$/.test(suffix);

  const recovering =
    method === "POST" &&
    /^\/[a-f0-9]{24}\/recover$/.test(suffix);

  if (!reading && !uploading && !updating && !recovering) {
    throw new ApiFailure(400);
  }

  const uploadFile =
    uploading &&
    typeof File !== "undefined" &&
    body instanceof File
      ? body
      : undefined;

  if (uploading) {
    if (!uploadFile || uploadFile.size === 0) {
      throw new ApiFailure(400);
    }

    if (uploadFile.size > MEDIA_MAX_BYTES) {
      throw new ApiFailure(413);
    }

    if (!MEDIA_IMAGE_TYPES.has(uploadFile.type)) {
      throw new ApiFailure(415);
    }
  } else if (
    typeof File !== "undefined" &&
    body instanceof File
  ) {
    throw new ApiFailure(400);
  }

  if (reading && body !== undefined) {
    throw new ApiFailure(400);
  }

  try {
    const csrf =
      method === "GET" ? undefined : await csrfToken();

    const requestBody =
      method === "GET"
        ? undefined
        : uploadFile ?? JSON.stringify(body ?? {});

    const response = await fetch(
      apiBaseUrl() + "admin/media" + suffix,
      {
        method,

        credentials: "include",

        cache: "no-store",

        redirect: "error",

        referrerPolicy: "no-referrer",

        signal: AbortSignal.timeout(
          uploading || recovering ? 35000 : 15000,
        ),

        headers: {
          Accept: "application/json",

          ...(method !== "GET"
            ? {
                "Content-Type":
                  uploadFile?.type ?? "application/json",
              }
            : {}),

          ...(csrf
            ? {
                "X-CSRF-Token": csrf,
              }
            : {}),
        },

        body: requestBody,
      },
    );

    if (!response.ok) {
      throw new ApiFailure(response.status);
    }

    let result: unknown;

    try {
      result = await response.json();
    } catch {
      throw new ApiFailure(502);
    }

    if (method !== "GET") {
      window.dispatchEvent(new Event("content-change"));
    }

    return result;
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) {
      signedOut();
    }

    throw error;
  }
}

/* =========================================================
   ADMIN NEWS API
========================================================= */

export async function newsRequest(
  suffix: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  body?: object,
): Promise<unknown> {
  const detail =
    /^\/[a-f0-9]{24}$/.test(suffix);

  const review =
    /^\/[a-f0-9]{24}\/review$/.test(suffix);

  const listing =
    suffix === "" ||
    /^\?[\w%+._=&*-]+$/.test(suffix);

  const workflow =
    /^\/[a-f0-9]{24}\/(?:assign|initialize-revision|approve|embargo|publish|cancel-schedule|unpublish)$/.test(
      suffix,
    );

  const approved =
    (method === "GET" &&
      (listing || detail || review)) ||
    (method === "POST" &&
      (suffix === "" || workflow)) ||
    (method === "PATCH" && detail) ||
    (method === "DELETE" && detail);

  if (!approved) {
    throw new ApiFailure(400);
  }

  if (
    (method === "GET" && body !== undefined) ||
    (method !== "GET" && body === undefined)
  ) {
    throw new ApiFailure(400);
  }

  try {
    const csrf =
      method === "GET" ? undefined : await csrfToken();

    const response = await request(
      "admin/news" + suffix,
      method,
      body,
      csrf,
    );

    let result: unknown;

    try {
      result = await response.json();
    } catch {
      throw new ApiFailure(502);
    }

    if (method !== "GET") {
      window.dispatchEvent(new Event("content-change"));
    }

    return result;
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) {
      signedOut();
    }

    throw error;
  }
}