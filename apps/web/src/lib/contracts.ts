import { z } from "zod";

const id = z.string().regex(/^[a-f0-9]{24}$/);
const proof = z.string().regex(/^[\w-]{43}$/);
export const account = z.strictObject({
  id,
  roles: z.array(z.string()).min(1),
  permissions: z.array(z.string()).min(1),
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
