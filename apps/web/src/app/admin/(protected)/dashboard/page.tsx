import { Overview } from "@/components/admin/overview";
import { requireAccount } from "@/lib/auth-server";

// This segment must wait for the current session or redirect.
export const instant = false;

export default async function Dashboard() {
  const actor = await requireAccount();
  return <Overview grants={actor.permissions} />;
}
