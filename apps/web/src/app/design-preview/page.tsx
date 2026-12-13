import { AdminTheme } from "@/components/admin/theme";
import { notFound } from "next/navigation";

import { AdminShell } from "@/components/admin/shell";
import { EmptyState } from "@/components/admin/workspace";
import "@/styles/admin.scss";

export const metadata = {
  title: "Dashboard preview | OpenMed Solutions",
  robots: { index: false, follow: false },
};

export default function Preview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <AdminTheme>
      <AdminShell>
        <EmptyState />
      </AdminShell>
    </AdminTheme>
  );
}
