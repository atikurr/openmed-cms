import { ArrowUpRight, ChartNoAxesCombined, History } from "lucide-react";

import styles from "../account/account.module.scss";

const metrics = [
  "Total pages",
  "Published pages",
  "Services",
  "Technologies",
  "Blog posts",
  "News",
  "New leads",
  "Qualified leads",
  "Media assets",
  "Website visitors",
];
const reports = [
  "Website traffic",
  "Lead trends",
  "Publishing activity",
  "Lead conversion",
  "Campaign performance",
];

type Metric =
  | { state: "ready"; value: number }
  | { state: "loading" | "unavailable" | "denied" | "error" };

function MetricValue({ metric }: { metric: Metric }) {
  switch (metric.state) {
    case "ready":
      return <strong>{metric.value.toLocaleString("en")}</strong>;
    case "loading":
      return (
        <span role="status" className="motion-safe:animate-pulse">
          Loading…
        </span>
      );
    case "denied":
      return <span>Access restricted</span>;
    case "error":
      return <span role="alert">Could not load</span>;
    case "unavailable":
      return <span>Unavailable</span>;
  }
}

export function MetricCard({
  title,
  metric,
}: {
  title: string;
  metric: Metric;
}) {
  return (
    <article className={styles.metric}>
      <h3>{title}</h3>
      <MetricValue metric={metric} />
    </article>
  );
}

export function Overview({
  values = {},
}: {
  values?: Partial<Record<string, Metric>>;
}) {
  return (
    <>
      <section className={styles.section}>
        <h1>Dashboard</h1>
        <div className="flex flex-wrap gap-5">
          <a href="/admin/profile">
            View profile <ArrowUpRight className="inline" size={16} />
          </a>
          <a href="/admin/security">
            Manage sessions <ArrowUpRight className="inline" size={16} />
          </a>
        </div>
      </section>
      <section className={styles.section}>
        <h2>Website overview</h2>
        <p>Metrics will appear when their data sources are connected.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {metrics.map((title) => (
            <MetricCard
              key={title}
              title={title}
              metric={values[title] ?? { state: "unavailable" }}
            />
          ))}
        </div>
      </section>
      <section className={styles.section}>
        <h2>
          <ChartNoAxesCombined className="inline" aria-hidden="true" />{" "}
          Analytics
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {reports.map((label) => (
            <article className={styles.metric} key={label}>
              <h3>{label}</h3>
              <p>Reporting unavailable</p>
            </article>
          ))}
        </div>
      </section>
      <section className={styles.section}>
        <h2>
          <History className="inline" aria-hidden="true" /> Recent activity
        </h2>
        <p>Activity feed unavailable</p>
      </section>
    </>
  );
}
