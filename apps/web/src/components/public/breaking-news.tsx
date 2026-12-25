"use client";

import { useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";

import styles from "./ticker.module.scss";

const announcements = [
  {
    id: "registration",
    title:
      "Explore medical device registration support in Bangladesh.",
    href: "/#services",
  },
  {
    id: "market-access",
    title:
      "Discover our Bangladesh Market Access Program.",
    href: "/#market-access",
  },
] as const;

export function BreakingNews() {
  const [paused, setPaused] = useState(false);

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
                aria-hidden={copy === 1 || undefined}
              >
                {announcements.map((item) => (
                  <div
                    key={item.id}
                    className={styles.item}
                  >
                    {copy === 0 ? (
                      <Link href={item.href}>
                        {item.title}
                      </Link>
                    ) : (
                      <span className={styles.copyText}>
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
            paused ? "Resume news" : "Pause news"
          }
          onClick={() => {
            setPaused((current) => !current);
          }}
        >
          {paused ? (
            <Play size={15} aria-hidden="true" />
          ) : (
            <Pause size={15} aria-hidden="true" />
          )}
        </button>
      </div>
    </aside>
  );
}