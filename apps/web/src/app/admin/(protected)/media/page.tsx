
import { redirect } from "next/navigation";

import { MediaLibrary } from "@/components/admin/media-library";

import { requireAccount } from "@/lib/auth-server";

export const instant = false;

/* =========================================================
   PROTECTED ADMIN MEDIA LIBRARY
========================================================= */

export default async function MediaPage() {
  const actor = await requireAccount();

  if (
    !actor.permissions.includes("media.manage")
  ) {
    redirect("/admin/dashboard");
  }

  const canManage =
    actor.roles.includes("super-admin") ||
    actor.roles.includes("administrator");

  return (
    <MediaLibrary
      canManage={canManage}
    />
  );
}
