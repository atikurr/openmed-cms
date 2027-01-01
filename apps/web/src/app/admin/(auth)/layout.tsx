
import { ThemeSwitcher } from "@/components/admin/theme";

import type { ReactNode } from "react";

import { SignIn } from "@/components/account/sign-in";

import {
  authenticationEnabled,
} from "@/lib/auth-server";

import styles from "@/components/account/account.module.scss";

export default function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <main className={styles.backdrop}>
      <section className={styles.panel}>
        <div className={styles.brand}>
          OpenMed Solutions

          <span className="ml-auto">
            <ThemeSwitcher />
          </span>
        </div>

        <SignIn
          enabled={authenticationEnabled()}
        />

        {children}
      </section>
    </main>
  );
}
