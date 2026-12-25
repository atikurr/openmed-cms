import { z } from "zod";
import { bootstrap } from "./contracts";

type Path =
  | "csrf"
  | "login"
  | "me"
  | "mfa/enroll"
  | "mfa/totp"
  | "mfa/recovery"
  | "mfa/regenerate"
  | "logout"
  | "logout-all"
  | "sessions"
  | `sessions/${string}`;

export class ApiFailure extends Error {
  constructor(public status: number) {
    super("Request failed");
  }
}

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

export async function contentRequest(
  path: string,
  method = "GET",
  body?: object,
) {
  if (
    !/^(dashboard\/summary|catalog\/(services|technologies|market-access|packages|posts|case-studies|training-programs)(?:\/[0-9a-f]{24}(?:\/(?:publish|unpublish))?)?(?:\?[\w%+._=&*-]+)?)$/.test(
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
    const csrf = method === "GET" ? undefined : await csrfToken();

    const response = await request("admin/pages" + suffix, method, body, csrf);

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

async function request(
  path: string,
  method: string,
  body?: object,
  csrf?: string,
) {
  if (
    process.env.NODE_ENV !== "development" ||
    location.origin !== "http://localhost:3000"
  ) {
    throw new ApiFailure(503);
  }

  const response = await fetch("http://localhost:5000/api/v1/" + path, {
    method,
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15000),
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    throw new ApiFailure(response.status);
  }

  return response;
}

export async function csrfToken() {
  return (await authRequest("csrf", bootstrap)).csrfToken;
}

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
