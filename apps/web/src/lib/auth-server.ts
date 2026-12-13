import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { account } from "./contracts";

// Only the owned full-stack child enables UI requests. The API independently
// enforces its disposable process, database identity and MFA checks.
export function isolated() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.OPENMED_DISPOSABLE_UI === "1" &&
    process.connected === true
  );
}

export const requireAccount = cache(async () => {
  if (!isolated()) redirect("/admin/login");
  const tokens = (await cookies()).getAll("openmed_dev_session");
  const value = tokens[0]?.value;
  if (tokens.length !== 1 || !value || !/^[\w-]{43}$/.test(value))
    redirect("/admin/login");
  try {
    const response = await fetch("http://127.0.0.1:5000/api/v1/auth/me", {
      headers: { cookie: "openmed_dev_session=" + value },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const payload = await response.json();
      const result = account.safeParse(payload.data);
      if (payload.success === true && result.success) return result.data;
    }
  } catch {
    // Do not disclose transport or database details.
  }
  redirect("/admin/login?expired=1");
});
