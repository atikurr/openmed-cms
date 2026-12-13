import { ThemeSwitcher } from "@/components/admin/theme";
import { Activity } from "lucide-react";
import type { ReactNode } from "react";
import { SignIn } from "@/components/account/sign-in";
import { isolated } from "@/lib/auth-server";
import styles from "@/components/account/account.module.scss";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.backdrop}>
      <section className={styles.panel}>
        <div className={styles.brand}>
          <Activity aria-hidden="true" />
          OpenMed Solutions
          <span className="ml-auto">
            <ThemeSwitcher />
          </span>
        </div>
        <SignIn enabled={isolated()} />
        {children}
      </section>
    </main>
  );
}
