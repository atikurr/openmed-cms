import type { Permission } from "../../lib/contracts";

export type ModuleLink = {
  label: string;
  permission?: Permission;
  href?: string;
};

export const previewPath = "/design-preview";

export const navigation: {
  label: string;
  items: ModuleLink[];
}[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: previewPath },
      { label: "Analytics" },
    ],
  },
  {
    label: "Content management",
    items: [
      { label: "Pages", permission: "pages.read" },
      { label: "Page Builder", permission: "pages.edit" },
      { label: "Services", permission: "pages.read" },
      { label: "Technologies", permission: "pages.read" },
      { label: "Market Access", permission: "pages.read" },
      { label: "Blog", permission: "pages.read" },
      { label: "News", permission: "news.publish" },
      { label: "Case Studies", permission: "pages.read" },
      { label: "Academy", permission: "pages.read" },
      { label: "FAQs", permission: "pages.read" },
      { label: "Media Library", permission: "media.manage" },
    ],
  },
  {
    label: "Appearance",
    items: [
      { label: "Themes", permission: "themes.manage" },
      { label: "Navigation", permission: "menus.manage" },
      {
        label: "Header and Footer",
        permission: "settings.manage",
      },
    ],
  },
  {
    label: "Business",
    items: [
      { label: "Leads and CRM", permission: "leads.read" },
      { label: "Forms", permission: "forms.manage" },
      { label: "Campaigns", permission: "campaigns.manage" },
    ],
  },
  {
    label: "AI and marketing",
    items: [
      { label: "AI Chatbot", permission: "chatbot.manage" },
      { label: "WhatsApp", permission: "settings.manage" },
      { label: "SEO", permission: "seo.manage" },
      { label: "Automation" },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Users and Roles", permission: "users.read" },
      { label: "Security" },
      { label: "Audit Logs", permission: "audit.read" },
      { label: "Settings", permission: "settings.manage" },
    ],
  },
];

const availableRoutes: Record<string, string> = {
  Pages: "/admin/pages",
  Services: "/admin/services",
  Technologies: "/admin/technologies",
  "Market Access": "/admin/market-access",
  Blog: "/admin/blog",
  "Case Studies": "/admin/case-studies",
  Academy: "/admin/academy",
};

export function activeModule(
  path: string,
  groups = navigation,
) {
  return groups
    .flatMap((group) => group.items)
    .filter(
      (item) =>
        item.href &&
        (path === item.href ||
          path.startsWith(item.href + "/")),
    )
    .sort(
      (left, right) =>
        (right.href?.length ?? 0) -
        (left.href?.length ?? 0),
    )[0];
}

export function breadcrumbs(
  path: string,
  children: readonly string[] = [],
) {
  const page = activeModule(path);

  return page
    ? ["Workspace", page.label, ...children]
    : ["Workspace"];
}

// Self-service security is available independently of business grants.
export function workspaceNavigation(
  grants: readonly Permission[],
) {
  return navigation
    .map((group) => ({
      label: group.label,
      items: group.items.flatMap((item): ModuleLink[] => {
        if (
          item.label === "Dashboard" ||
          item.label === "Security"
        ) {
          return [
            {
              label: item.label,
              href: "/admin/" + item.label.toLowerCase(),
            },
          ];
        }

        if (
          !item.permission ||
          !grants.includes(item.permission)
        ) {
          return [];
        }

        const href = availableRoutes[item.label];

        if (href) {
          return [{ ...item, href }];
        }

        return [item];
      }),
    }))
    .filter((group) => group.items.length > 0);
}