import { z } from "zod";

export const accountStatuses = ["active", "suspended", "disabled"] as const;

export const deviceClasses = [
  "desktop",
  "mobile",
  "tablet",
  "unknown",
] as const;

export const systemRoles = {
  "super-admin": "Super Admin",
  administrator: "Administrator",
  "content-editor": "Content Editor",
  "seo-manager": "SEO Manager",
  "sales-manager": "Sales Manager",
  "support-agent": "Support Agent",
} as const;

export const displayName = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const roleSlug = z
  .string()
  .max(64)
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);

export const resource = z
  .string()
  .max(48)
  .regex(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/);

export const permissionKey = z
  .string()
  .max(97)
  .refine((key) => {
    const parts = key.split(".");
    return (
      parts.length === 2 &&
      parts.every((part) => resource.safeParse(part).success)
    );
  });

// Untrusted profile edits have no account provisioning or permission fields.
export const profileInput = z.strictObject({ displayName });
export type ProfileInput = z.infer<typeof profileInput>;

// Output allowlist for a plain, unpopulated record. Extra fields are discarded.
export const profileOutput = z.object({ id: objectId, displayName });
export type ProfileOutput = z.infer<typeof profileOutput>;

// Internal storage formats only. These checks do not perform cryptography.
export const argon2id = z
  .string()
  .max(512)
  .regex(
    /^\$argon2id\$v=19\$m=[1-9]\d*,t=[1-9]\d*,p=[1-9]\d*\$[A-Za-z0-9+/]{22,}\$[A-Za-z0-9+/]{43,}$/,
  );

export const tokenDigest = z.string().regex(/^[a-f0-9]{64}$/);

export const auditMetadata = z.strictObject({
  channel: z.enum(["admin", "system"]).optional(),
  reason: z
    .enum(["policy", "user_request", "security", "maintenance"])
    .optional(),
});
