
import { Suspense, type ReactNode } from "react";

import { Header } from "@/components/public/header";
import { Footer } from "@/components/public/footer";

import { getAnnouncements } from "@/lib/public/announcements";

import styles from "@/components/public/site.module.scss";
import background from "@/components/public/background.module.scss";

type Props = {
  children: ReactNode;
};

async function PublicHeader() {
  const announcements = await getAnnouncements();

  return (
    <Header announcements={announcements} />
  );
}

export default function PublicLayout({
  children,
}: Props) {
  return (
    <div
      className={`${styles.site} ${background.canvas}`}
    >
      <a
        href="#main-content"
        className={styles.skipLink}
      >
        Skip to main content
      </a>

      <Suspense fallback={<Header />}>
        <PublicHeader />
      </Suspense>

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
