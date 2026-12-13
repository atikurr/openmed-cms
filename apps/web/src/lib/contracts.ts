import { z } from "zod";

// Compared with the server catalog by the web contract tests.
export const permission = z.enum([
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
]);
export type Permission = z.infer<typeof permission>;
type Requirement =
  Permission | { all: readonly Permission[] } | { any: readonly Permission[] };

export function permits(
  grants: readonly Permission[] | undefined,
  requirement: Requirement,
) {
  if (
    !grants?.length ||
    !grants.every((key) => permission.safeParse(key).success)
  )
    return false;
  if (typeof requirement === "string") return grants.includes(requirement);
  const keys = "all" in requirement ? requirement.all : requirement.any;
  if (!keys.length || !keys.every((key) => permission.safeParse(key).success))
    return false;
  const granted = (key: Permission) => grants.includes(key);
  return "all" in requirement ? keys.every(granted) : keys.some(granted);
}

const id = z.string().regex(/^[a-f0-9]{24}$/);
const proof = z.string().regex(/^[\w-]{43}$/);
export const account = z.strictObject({
  id,
  roles: z
    .array(
      z
        .string()
        .max(64)
        .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/),
    )
    .min(1)
    .max(32),
  permissions: z
    .array(permission)
    .min(1)
    .refine((keys) => new Set(keys).size === keys.length),
  recent: z.boolean(),
});
export type Account = z.infer<typeof account>;
export const login = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z
    .string()
    .max(256)
    .refine((value) => {
      const length = Array.from(value).length;
      return (
        length >= 15 &&
        length <= 128 &&
        !/\p{Cs}/u.test(value) &&
        new TextEncoder().encode(value).length <= 512
      );
    }),
});
export const bootstrap = z.strictObject({ csrfToken: proof });
export const challenge = z.strictObject({
  id,
  proof,
  secret: z
    .string()
    .regex(/^[A-Z2-7]{32}$/)
    .optional(),
});
export const recoveryCode = z.string().regex(/^[0-5]-[a-f0-9]{40}$/);
export const codes = z.array(recoveryCode).length(6);
export const completed = z.strictObject({ recoveryCodes: codes.optional() });
export const sessions = z.array(
  z.strictObject({
    id,
    current: z.boolean(),
    createdAt: z.iso.datetime(),
    lastActivityAt: z.iso.datetime(),
    idleExpiresAt: z.iso.datetime(),
    absoluteExpiresAt: z.iso.datetime(),
  }),
);
export type SessionRow = z.infer<typeof sessions>[number];

export function sessionPath(value: string): `sessions/${string}` {
  return `sessions/${id.parse(value)}`;
}
