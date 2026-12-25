import { Count } from "./summary";
import {
  BookOpen,
  Bot,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Contact,
  Cpu,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  History,
  Images,
  LayoutDashboard,
  LockKeyhole,
  Map,
  Megaphone,
  MessageCircle,
  Monitor,
  Newspaper,
  Palette,
  PanelsTopLeft,
  PanelTop,
  Search,
  Settings,
  Shield,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import { Hint } from "@/components/ui/tooltip";

import type { Permission } from "@/lib/contracts";
import { activeModule, navigation, workspaceNavigation } from "./navigation";
import styles from "./shell.module.scss";

const icons: Record<string, LucideIcon> = {
  Dashboard: LayoutDashboard,
  Analytics: ChartNoAxesCombined,
  Pages: FileText,
  "Page Builder": PanelsTopLeft,
  Services: BriefcaseBusiness,
  Technologies: Cpu,
  "Market Access": Globe,
  Blog: BookOpen,
  News: Newspaper,
  "Case Studies": FolderOpen,
  Academy: GraduationCap,
  FAQs: CircleHelp,
  "Media Library": Images,
  Themes: Palette,
  Navigation: Map,
  "Header and Footer": PanelTop,
  "Leads and CRM": Contact,
  Forms: ClipboardList,
  Campaigns: Megaphone,
  "AI Chatbot": Bot,
  WhatsApp: MessageCircle,
  SEO: Search,
  Automation: Workflow,
  "Users and Roles": Users,
  Security: Shield,
  "Audit Logs": History,
  Settings,
};

export function AdminSidebar({
  path,
  grants,
  compact = false,
  close,
}: {
  path: string;
  grants: readonly Permission[];
  compact?: boolean;
  close?: () => void;
}) {
  const workspace = path.startsWith("/admin/");
  const groups = workspace ? workspaceNavigation(grants) : navigation;
  const active = activeModule(path, groups);
  return (
    <>
      <div className={styles.brand} aria-label="OpenMed Solutions">
        {compact && "OM"}
        {!compact && (
          <span>
            OpenMed<small>Solutions</small>
          </span>
        )}
      </div>
      <nav aria-label="Main navigation" className={styles.menu}>
        {groups.map((group) => {
          const items = group.items.map((item) => {
            const Icon = icons[item.label];
            const label = item.label + (item.href ? "" : " — unavailable");
            const content = (
              <>
                <Icon size={18} aria-hidden="true" />
                {!compact && item.label}
                {workspace && !compact && item.href && (
                  <Count label={item.label} />
                )}
              </>
            );
            return (
              <li key={item.label}>
                <Hint label={compact ? label : undefined}>
                  {item.href ? (
                    <a
                      href={item.href}
                      onClick={close}
                      aria-current={active === item ? "page" : undefined}
                      aria-label={label}
                    >
                      {content}
                    </a>
                  ) : (
                    <button
                      type="button"
                      aria-disabled="true"
                      aria-label={label}
                    >
                      {content}
                      {!compact && (
                        <LockKeyhole
                          size={13}
                          className="ml-auto"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )}
                </Hint>
              </li>
            );
          });
          return compact ? (
            <ul key={group.label} aria-label={group.label}>
              {items}
            </ul>
          ) : (
            <details key={group.label} open>
              <summary>
                {group.label}
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <ul>{items}</ul>
            </details>
          );
        })}
      </nav>
      <div className={styles.foot}>
        <Monitor size={18} aria-hidden="true" />
        {!compact && (workspace ? "Admin workspace" : "Design preview")}
      </div>
    </>
  );
}
