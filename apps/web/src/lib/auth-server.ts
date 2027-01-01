
import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { account } from "./contracts";

const DEVELOPMENT_API_URL =
  "http://127.0.0.1:5000/api/v1";

const DEVELOPMENT_SESSION_COOKIE =
  "openmed_dev_session";

const PRODUCTION_SESSION_COOKIE =
  "__Host-openmed_session";

export function isolated(): boolean {
  if (process.env.NODE_ENV !== "development") {
    return false;
  }

  const disposable =
    process.env.OPENMED_DISPOSABLE_UI === "1";

  const development =
    process.env.OPENMED_DEV_AUTH_ENABLED === "true";

  if (disposable) {
    return (
      !development &&
      process.connected === true
    );
  }

  return development;
}

function authenticationConfig() {
  if (process.env.NODE_ENV === "development") {
    if (!isolated()) {
      return null;
    }

    return {
      apiUrl: DEVELOPMENT_API_URL,
      sessionCookie: DEVELOPMENT_SESSION_COOKIE,
    };
  }

  if (process.env.NODE_ENV !== "production") {
    return null;
  }

  if (
    process.env.OPENMED_DEV_AUTH_ENABLED === "true" ||
    process.env.OPENMED_DISPOSABLE_UI === "1"
  ) {
    return null;
  }

  const configured =
    process.env.OPENMED_SITE_ORIGIN;

  if (!configured) {
    return null;
  }

  try {
    const origin = new URL(configured);

    if (
      origin.protocol !== "https:" ||
      origin.origin !== configured ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash ||
      origin.hostname === "localhost" ||
      origin.hostname === "127.0.0.1" ||
      origin.hostname === "[::1]"
    ) {
      return null;
    }

    return {
      apiUrl: `${origin.origin}/api/v1`,
      sessionCookie: PRODUCTION_SESSION_COOKIE,
    };
  } catch {
    return null;
  }
}

export function authenticationEnabled(): boolean {
  return authenticationConfig() !== null;
}

function validSessionToken(
  value: string | undefined,
): value is string {
  if (
    !value ||
    !/^[A-Za-z0-9_-]{43}$/.test(value)
  ) {
    return false;
  }

  try {
    const decoded = Buffer.from(
      value,
      "base64url",
    );

    return (
      decoded.length === 32 &&
      decoded.toString("base64url") === value
    );
  } catch {
    return false;
  }
}

export const requireAccount = cache(async () => {
  const config = authenticationConfig();

  if (!config) {
    redirect("/admin/login");
  }

  const cookieStore = await cookies();

  const tokens = cookieStore.getAll(
    config.sessionCookie,
  );

  const value = tokens[0]?.value;

  if (
    tokens.length !== 1 ||
    !validSessionToken(value)
  ) {
    redirect("/admin/login");
  }

  try {
    const response = await fetch(
      `${config.apiUrl}/auth/me`,
      {
        method: "GET",

        headers: {
          Accept: "application/json",

          cookie:
            `${config.sessionCookie}=${value}`,
        },

        cache: "no-store",

        redirect: "error",

        signal: AbortSignal.timeout(5000),
      },
    );

    if (response.ok) {
      const payload = await response.json();

      const result = account.safeParse(
        payload.data,
      );

      if (
        payload.success === true &&
        result.success
      ) {
        return result.data;
      }
    }
  } catch {
    // Keep authentication failures private.
  }

  redirect("/admin/login?expired=1");
});
