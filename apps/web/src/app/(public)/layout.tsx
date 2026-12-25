import type { ReactNode } from "react";

import { Header } from "@/components/public/header";
import { Footer } from "@/components/public/footer";

import styles from "@/components/public/site.module.scss";
import background from "@/components/public/background.module.scss";

type Props = {
  children: ReactNode;
};

export default function PublicLayout({ children }: Props) {
  return (
    <div className={`${styles.site} ${background.canvas}`}>
      <a
        href="#main-content"
        className={styles.skipLink}
      >
        Skip to main content
      </a>

      <Header />

      <main
        id="main-content"
        className={`${styles.main} ${background.content}`}
      >
        {children}
      </main>

      <Footer />
    </div>
  );
}