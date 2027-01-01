import { notFound } from "next/navigation";

import {
  LeadsDashboard,
} from "@/components/admin/leads-dashboard";

import {
  requireAccount,
} from "@/lib/auth-server";

/* =========================================================
   PROTECTED CRM PAGE
========================================================= */

export const instant = false;

export default async function LeadsPage() {
  const actor = await requireAccount();

  if (!actor.permissions.includes("leads.read")) {
    notFound();
  }

  return <LeadsDashboard />;
}