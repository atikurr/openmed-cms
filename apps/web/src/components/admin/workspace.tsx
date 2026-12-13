import { Eye, LockKeyhole } from "lucide-react";

import styles from "./shell.module.scss";

export function LoadingState() {
  return (
    <div
      role="status"
      className="motion-safe:animate-pulse rounded-xl bg-muted p-8"
    >
      Loading workspace…
    </div>
  );
}

export function EmptyState() {
  return (
    <>
      <div className={styles.heading}>
        <h1>Dashboard</h1>
        <span>
          <Eye size={16} aria-hidden="true" />
          Design preview
        </span>
      </div>
      <section className={styles.empty} aria-labelledby="empty-title">
        <svg width="216" height="156" viewBox="0 0 216 156" aria-hidden="true">
          <ellipse cx="108" cy="138" rx="85" ry="9" fill="var(--accent)" />
          <circle cx="106" cy="76" r="74" fill="var(--accent)" />
          <g transform="rotate(-9 95 76)">
            <rect
              x="30"
              y="31"
              width="137"
              height="98"
              rx="11"
              fill="var(--primary)"
              opacity=".22"
            />
          </g>
          <rect
            x="42"
            y="29"
            width="139"
            height="102"
            rx="10"
            fill="var(--surface)"
            stroke="var(--primary)"
            strokeWidth="2"
          />
          <path
            d="M42 51V39Q42 29 52 29H171Q181 29 181 39V51Z"
            fill="var(--primary)"
          />
          {[54, 62, 70].map((x) => (
            <circle key={x} cx={x} cy="40" r="2" fill="white" />
          ))}
          <rect
            x="53"
            y="61"
            width="30"
            height="59"
            rx="4"
            fill="var(--accent)"
          />
          <path
            d="M95 65H132M95 76H164M95 87H150"
            stroke="var(--border)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <rect
            x="92"
            y="99"
            width="38"
            height="16"
            rx="4"
            fill="var(--mint)"
          />
          <circle
            cx="174"
            cy="113"
            r="24"
            fill="var(--green)"
            stroke="var(--surface)"
            strokeWidth="4"
          />
          <path
            d="M161 113H168L172 104L177 122L181 113H187"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
        <h2 id="empty-title">Your workspace is empty</h2>
        <p>
          Explore the navigation and layout. Content and account tools are
          unavailable in this preview.
        </p>
        <span>
          <LockKeyhole size={15} aria-hidden="true" />
          No administrator signed in
        </span>
      </section>
    </>
  );
}
