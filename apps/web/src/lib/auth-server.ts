import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { account } from "./contracts";

const API_URL = "http://127.0.0.1:5000/api/v1";
const SESSION_COOKIE = "openmed_dev_session";

export function isolated(): boolean {
  if (process.env.NODE_ENV !== "development") {
    return false;
  }

  const disposable = process.env.OPENMED_DISPOSABLE_UI === "1";

  const development = process.env.OPENMED_DEV_AUTH_ENABLED === "true";

  if (disposable) {
    return !development && process.connected === true;
  }

  return development;
}

export const requireAccount = cache(async () => {
  if (!isolated()) {
    redirect("/admin/login");
  }

  const tokens = (await cookies()).getAll(SESSION_COOKIE);
  const value = tokens[0]?.value;

  if (tokens.length !== 1 || !value || !/^[\w-]{43}$/.test(value)) {
    redirect("/admin/login");
  }

  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: {
        cookie: `${SESSION_COOKIE}=${value}`,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      const payload = await response.json();
      const result = account.safeParse(payload.data);

      if (payload.success === true && result.success) {
        return result.data;
      }
    }
  } catch {
    // Keep authentication failures private.
  }

  redirect("/admin/login?expired=1");
});
