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
  if (
    process.env.NODE_ENV !== "development" ||
    location.origin !== "http://localhost:3000"
  )
    throw new ApiFailure(503);
  const remove = path.startsWith("sessions/");
  if (remove && !/^sessions\/[a-f0-9]{24}$/.test(path))
    throw new ApiFailure(400);
  const response = await fetch("http://localhost:5000/api/v1/auth/" + path, {
    method: remove ? "DELETE" : body ? "POST" : "GET",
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
  if (!response.ok) throw new ApiFailure(response.status);
  const result = z
    .object({ success: z.literal(true), data: schema })
    .safeParse(await response.json());
  if (!result.success) throw new ApiFailure(502);
  return result.data.data;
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
