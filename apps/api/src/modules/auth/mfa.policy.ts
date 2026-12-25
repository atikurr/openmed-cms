import { developmentAccountFilter } from "./development.account.js";
import { developmentGuard } from "./development.guard.js";
import { disposableGuard } from "./disposable.js";

export function disposableMfaPolicy(replica: string, owned: () => void) {
  const guard = disposableGuard(replica, owned);

  return {
    mode: "disposable" as const,
    guard,

    accountFilter() {
      guard();

      return {
        email: /@example\.test$/,
        status: "active" as const,
        emailVerifiedAt: { $type: "date" as const },
        passwordChangedAt: { $type: "date" as const },
        credentialVersion: { $gte: 1 },
      };
    },

    allowsEmail(email: string): boolean {
      guard();

      return email.endsWith("@example.test");
    },
  };
}

export function developmentMfaPolicy() {
  const guard = developmentGuard();
  const expectedEmail = developmentAccountFilter().email;

  function check(): void {
    guard();

    if (developmentAccountFilter().email !== expectedEmail) {
      throw new Error("Development authentication configuration changed");
    }
  }

  check();

  return {
    mode: "development" as const,
    guard: check,

    accountFilter() {
      check();

      return developmentAccountFilter();
    },

    allowsEmail(email: string): boolean {
      check();

      return email === expectedEmail;
    },
  };
}

export type MfaAccessPolicy =
  | ReturnType<typeof disposableMfaPolicy>
  | ReturnType<typeof developmentMfaPolicy>;
