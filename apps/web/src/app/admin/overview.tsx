"use client";

import { refresh, useSummary } from "./summary";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  History,
} from "lucide-react";

import { permits, type Permission } from "@/lib/contracts";
import styles from "../account/account.module.scss";

const counts: Record<string, string> = {
  "Total pages": "pages",
  "Published pages": "pagesPublished",
  "Draft pages": "pagesDraft",
  Services: "services",
  "Published services": "servicesPublished",
  "Draft services": "servicesDraft",
  Technologies: "technologies",
  "Published technologies": "technologiesPublished",
  "Market Access": "programs",
  Packages: "packages",
  "Blog posts": "posts",
  "Published blog posts": "postsPublished",
  "Draft blog posts": "postsDraft",
  "Case Studies": "caseStudies",
  "Published case studies": "caseStudiesPublished",
  "Draft case studies": "caseStudiesDraft",
  Academy: "trainingPrograms",
  "Published training programs": "trainingProgramsPublished",
  "Draft training programs": "trainingProgramsDraft",
};

const requirements: Record<string, Permission> = {
  News: "news.publish",
  "New leads": "leads.read",
  "Qualified leads": "leads.read",
  "Media assets": "media.manage",
  "Lead trends": "leads.read",
  "Publishing activity": "pages.read",
  "Lead conversion": "leads.read",
  "Campaign performance": "campaigns.manage",
};

const metrics = [
  ...Object.keys(counts),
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
  | {
      state:
        | "loading"
        | "unavailable"
        | "denied"
        | "error";
    };

function MetricValue({ metric }: { metric: Metric }) {
  switch (metric.state) {
    case "ready":
      return <strong>{metric.value.toLocaleString("en")}</strong>;

    case "loading":
      return (
        <span
          role="status"
          className="motion-safe:animate-pulse"
        >
          Loading...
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
  grants,
  values = {},
}: {
  grants: readonly Permission[];
  values?: Partial<Record<string, Metric>>;
}) {
  const result = useSummary();

  const visibleReports = reports.filter(
    (label) =>
      !requirements[label] ||
      permits(grants, requirements[label]),
  );

  function metricFor(title: string): Metric {
    if (counts[title]) {
      if (!permits(grants, "pages.read")) {
        return { state: "denied" };
      }

      if (!result) {
        return {
          state: result === null ? "error" : "loading",
        };
      }

      const value = result.metrics[counts[title]];

      return value === undefined
        ? { state: "unavailable" }
        : { state: "ready", value };
    }

    const key = requirements[title];

    // Visitor and traffic metrics require a verified analytics source.
    if (!key) {
      return { state: "unavailable" };
    }

    if (!permits(grants, key)) {
      return { state: "denied" };
    }

    return values[title] ?? { state: "unavailable" };
  }

  return (
    <>
      <section className={styles.section}>
        <h1>Dashboard</h1>

        <div className="flex flex-wrap gap-5">
          <a href="/admin/profile">
            View profile{" "}
            <ArrowUpRight className="inline" size={16} />
          </a>

          <a href="/admin/security">
            Manage sessions{" "}
            <ArrowUpRight className="inline" size={16} />
          </a>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Website overview</h2>

        {grants.includes("pages.read") && (
          <div className="flex items-center gap-3">
            <button onClick={refresh}>Refresh</button>

            {result && (
              <p>
                Updated{" "}
                {new Date(
                  result.updatedAt,
                ).toLocaleTimeString()}
              </p>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {metrics.map((title) => (
            <MetricCard
              key={title}
              title={title}
              metric={metricFor(title)}
            />
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>
          <ChartNoAxesCombined
            className="inline"
            aria-hidden="true"
          />{" "}
          Analytics
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleReports.map((label) => (
            <article
              className={styles.metric}
              key={label}
            >
              <h3>{label}</h3>
              <p>Reporting unavailable</p>
            </article>
          ))}
        </div>
      </section>

      {permits(grants, "audit.read") && (
        <section className={styles.section}>
          <h2>
            <History
              className="inline"
              aria-hidden="true"
            />{" "}
            Recent activity
          </h2>

          <p>Activity feed unavailable</p>
        </section>
      )}
    </>
  );
}