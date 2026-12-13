import { Overview } from "@/components/admin/overview";
import { requireAccount } from "@/lib/auth-server";

export default async function Dashboard() {
  await requireAccount();
  return <Overview />;
}
