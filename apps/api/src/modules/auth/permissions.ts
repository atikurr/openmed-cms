import { systemRoles } from "./auth.validation.js";

export const matrix = {
  "super-admin": [
    "users.read",
    "users.manage",
    "roles.manage",
    "audit.read",
    "pages.read",
    "pages.edit",
    "pages.publish",
    "media.manage",
    "themes.manage",
    "menus.manage",
    "settings.manage",
    "forms.manage",
    "leads.read",
    "leads.assign",
    "leads.update",
    "leads.export",
    "notes.manage",
    "news.publish",
    "campaigns.manage",
    "seo.manage",
    "knowledge.approve",
    "chatbot.manage",
  ],
  administrator: [
    "users.read",
    "pages.read",
    "pages.edit",
    "pages.publish",
    "media.manage",
    "themes.manage",
    "menus.manage",
    "settings.manage",
    "forms.manage",
    "news.publish",
    "campaigns.manage",
    "seo.manage",
  ],
  "content-editor": ["pages.read", "pages.edit", "media.manage"],
  "seo-manager": ["pages.read", "seo.manage"],
  "sales-manager": [
    "leads.read",
    "leads.assign",
    "leads.update",
    "notes.manage",
  ],
  "support-agent": ["leads.read", "notes.manage"],
} as const satisfies Record<keyof typeof systemRoles, readonly string[]>;

export type PermissionKey = (typeof matrix)["super-admin"][number];
export type Principal = {
  id: string;
  roles: string[];
  permissions: PermissionKey[];
  recent: boolean;
};

export function known(key: string): key is PermissionKey {
  return matrix["super-admin"].some((value) => value === key);
}

export function roleAllows(slug: string, system: boolean, key: PermissionKey) {
  if (system) {
    if (!Object.hasOwn(systemRoles, slug)) return false;
    return matrix[slug as keyof typeof matrix].some((grant) => grant === key);
  }
  // Custom roles start with a limited, explicitly reviewed subset.
  return (
    !Object.hasOwn(systemRoles, slug) &&
    ["pages.read", "pages.edit", "media.manage", "seo.manage"].includes(key)
  );
}

type Scope = {
  resource: string;
  inScope: boolean;
  assignedTo?: string;
  author?: string;
  target?: string;
  protectedAccount?: boolean;
  publicSetting?: boolean;
  approved?: boolean;
};

export function allowed(actor: Principal, key: string, scope: Scope) {
  if (
    !known(key) ||
    !actor.permissions.includes(key) ||
    !scope.inScope ||
    scope.resource !== key.split(".")[0]
  )
    return false;
  switch (key) {
    case "users.manage":
      return (
        actor.recent &&
        Boolean(scope.target) &&
        actor.id !== scope.target &&
        (scope.protectedAccount === false ||
          actor.roles.includes("super-admin"))
      );
    case "roles.manage":
      return (
        actor.recent &&
        scope.protectedAccount === false &&
        Boolean(scope.target) &&
        scope.target !== actor.id
      );
    case "settings.manage":
      return scope.publicSetting === true;
    case "leads.read":
    case "notes.manage":
      if (
        !actor.roles.includes("sales-manager") &&
        !actor.roles.includes("super-admin") &&
        scope.assignedTo !== actor.id
      )
        return false;
      return key !== "notes.manage" || scope.author === actor.id;
    case "leads.assign":
      return scope.approved === true && Boolean(scope.assignedTo);
    case "leads.export":
    case "knowledge.approve":
    case "chatbot.manage":
      return (
        actor.roles.includes("super-admin") &&
        actor.recent &&
        scope.approved === true
      );
    case "pages.publish":
    case "news.publish":
    case "campaigns.manage":
    case "media.manage":
      return scope.approved === true;
    default:
      return true;
  }
}
