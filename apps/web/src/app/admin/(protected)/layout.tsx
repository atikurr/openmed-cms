import { SummaryProvider } from "@/components/admin/summary";
import { Suspense, type ReactNode } from "react";
import { SessionBoundary } from "@/components/account/boundary";
import { AdminShell } from "@/components/admin/shell";
import { requireAccount } from "@/lib/auth-server";

async function Verified({ children }: { children: ReactNode }) {
  const actor = await requireAccount();
  return (
    <SessionBoundary actor={actor}>
      <SummaryProvider
        key={actor.id}
        enabled={actor.permissions.includes("pages.read")}
      >
        <AdminShell grants={actor.permissions}>{children}</AdminShell>
      </SummaryProvider>
    </SessionBoundary>
  );
}

// This segment must wait for the current session or redirect.
export const instant = false;

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p role="status">Checking access…</p>}>
      <Verified>{children}</Verified>
    </Suspense>
  );
}
