import { Suspense } from "react";

import {
  getPublicList,
  getPublicNewsList,
} from "@/lib/public/api";

import { contentPath } from "@/lib/public/routes";
import { publicNewsPath } from "@/lib/public/news-contract";

import {
  InsightsView,
  type InsightGroup,
} from "./insights-view";

import styles from "./insights.module.scss";

/* =========================================================
   LOAD PUBLISHED BLOG AND CASE STUDIES
========================================================= */

async function loadCatalog(
  section: "blog" | "case-studies",
): Promise<InsightGroup> {
  try {
    const result = await getPublicList(section, {
      page: 1,
      limit: 3,
    });

    return {
      status: "ready",

      items: result.data.map((item) => ({
        slug: item.slug,
        title: item.title,
        summary: item.summary,
        publishedAt: item.publishedAt,
        href: contentPath(section, item.slug),
        image: null,
      })),
    };
  } catch {
    return {
      status: "unavailable",
      items: [],
    };
  }
}

/* =========================================================
   LOAD PUBLISHED NEWS
========================================================= */

async function loadNews(): Promise<InsightGroup> {
  try {
    const result = await getPublicNewsList({
      page: 1,
      limit: 3,
    });

    return {
      status: "ready",

      items: result.data.map((item) => ({
        slug: item.slug,
        title: item.title,
        summary: item.summary,
        publishedAt: item.publishedAt,
        href: publicNewsPath(item.slug),
        image: item.featuredImage,
      })),
    };
  } catch {
    return {
      status: "unavailable",
      items: [],
    };
  }
}

/* =========================================================
   LOAD PUBLIC INSIGHTS IN PARALLEL
========================================================= */

async function PublishedInsights() {
  const [blog, news, caseStudies] = await Promise.all([
    loadCatalog("blog"),
    loadNews(),
    loadCatalog("case-studies"),
  ]);

  return (
    <InsightsView
      blog={blog}
      news={news}
      caseStudies={caseStudies}
    />
  );
}

/* =========================================================
   PUBLIC INSIGHTS SECTION
========================================================= */

export function Insights() {
  return (
    <Suspense
      fallback={
        <section className={styles.section}>
          <div className={styles.container}>
            <p role="status">Loading insights...</p>
          </div>
        </section>
      }
    >
      <PublishedInsights />
    </Suspense>
  );
}