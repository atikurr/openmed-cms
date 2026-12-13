import { AdminTheme } from "@/components/admin/theme";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/admin.scss";

export const metadata: Metadata = {
  title: "OpenMed Solutions | Administration",
  description: "OpenMed administration",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminTheme>{children}</AdminTheme>;
}
