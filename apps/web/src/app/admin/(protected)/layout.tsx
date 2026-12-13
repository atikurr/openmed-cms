import { Suspense, type ReactNode } from "react";
import { SessionBoundary } from "@/components/account/boundary";
import { AdminShell } from "@/components/admin/shell";
import { requireAccount } from "@/lib/auth-server";

async function Verified({ children }: { children: ReactNode }) {
  const actor = await requireAccount();
  return (
    <SessionBoundary actor={actor}>
      <AdminShell>{children}</AdminShell>
    </SessionBoundary>
  );
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p role="status">Checking access…</p>}>
      <Verified>{children}</Verified>
    </Suspense>
  );
}
