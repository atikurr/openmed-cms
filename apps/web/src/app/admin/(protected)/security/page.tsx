import { requireAccount } from "@/lib/auth-server";
import { Security } from "@/components/account/security";

// This segment must wait for the current session or redirect.
export const instant = false;

export default async function SecurityPage() {
  const actor = await requireAccount();
  return <Security recent={actor.recent} />;
}
