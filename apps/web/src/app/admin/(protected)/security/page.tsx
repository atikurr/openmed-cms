import { requireAccount } from "@/lib/auth-server";
import { Security } from "@/components/account/security";

export default async function SecurityPage() {
  const actor = await requireAccount();
  return <Security recent={actor.recent} />;
}
