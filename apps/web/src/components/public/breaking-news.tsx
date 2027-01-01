
"use client";

import { useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";

import { publicNavigation as routes } from "@/lib/public/navigation";

import styles from "./ticker.module.scss";

export type Announcement = {
  id: string;
  title: string;
  href: string;
};

type Props = {
  announcements?: readonly Announcement[];
};

const defaultAnnouncements: readonly Announcement[] = [
  {
    id: "registration",
    title:
      "Explore medical device registration support in Bangladesh.",
    href: routes.medicalDeviceRegistration,
  },
  {
    id: "market-access",
    title:
      "Discover our Bangladesh Market Access Program.",
    href: routes.marketAccess,
  },
];

export function BreakingNews({
  announcements = defaultAnnouncements,
}: Props) {
  const [paused, setPaused] = useState(false);

  const items =
    announcements.length > 0
      ? announcements
      : defaultAnnouncements;

  return (
    <aside
      className={styles.ticker}
      aria-label="Breaking news"
    >
      <div className={styles.container}>
        <span className={styles.label}>
          <span
            className={styles.indicator}
            aria-hidden="true"
          />

          Breaking News
        </span>

        <div className={styles.viewport}>
          <div
            className={`${styles.track} ${
              paused ? styles.paused : ""
            }`}
          >
            {[0, 1].map((copy) => (
              <div
                key={copy}
                className={styles.group}
                aria-hidden={
                  copy === 1 || undefined
                }
              >
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={styles.item}
                  >
                    {copy === 0 ? (
                      <Link href={item.href}>
                        {item.title}
                      </Link>
                    ) : (
                      <span
                        className={styles.copyText}
                      >
                        {item.title}
                      </span>
                    )}

                    <span
                      className={styles.separator}
                      aria-hidden="true"
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          className={styles.accessibleControl}
          aria-label={
            paused
              ? "Resume news"
              : "Pause news"
          }
          onClick={() => {
            setPaused((current) => !current);
          }}
        >
          {paused ? (
            <Play
              size={15}
              aria-hidden="true"
            />
          ) : (
            <Pause
              size={15}
              aria-hidden="true"
            />
          )}
        </button>
      </div>
    </aside>
  );
}
