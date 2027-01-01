import { redirect } from "next/navigation";

import { requireAccount } from "@/lib/auth-server";

import { NewsDashboard } from "@/components/news/news-dashboard";

import type { NewsAccess } from "@/lib/news-contract";

/* =========================================================
   DYNAMIC AUTHORIZATION
========================================================= */

export const instant = false;

/* =========================================================
   PROTECTED NEWS WORKSPACE
========================================================= */

export default async function NewsPage() {
  const actor = await requireAccount();

  const canRead = actor.permissions.includes("pages.read");

  if (!canRead) {
    redirect("/admin/dashboard");
  }

  const administrator =
    actor.roles.includes("super-admin") ||
    actor.roles.includes("administrator");

  const canUseMedia =
    actor.permissions.includes("media.manage");

  const access: NewsAccess = {
    actorId: actor.id,

    canEdit: actor.permissions.includes("pages.edit"),

    canReview:
      administrator &&
      actor.permissions.includes("news.publish"),

    canUseMedia,

    canUploadMedia:
      administrator && canUseMedia,
  };

  return <NewsDashboard access={access} />;
}