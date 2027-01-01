"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import Image from "next/image";
import Link from "next/link";

import {
  ArrowRight,
  BookOpen,
  Layers,
  Megaphone,
} from "lucide-react";

import type { MediaImage } from "@/lib/media-contract";

import styles from "./insights.module.scss";

export type InsightItem = {
  title: string;
  slug: string;
  summary: string;
  href: string;
  publishedAt: string;
  image: MediaImage | null;
};

export type InsightGroup = {
  status: "ready" | "unavailable";
  items: InsightItem[];
};

type InsightsViewProps = {
  blog: InsightGroup;
  news: InsightGroup;
  caseStudies: InsightGroup;
};

const blogImages = [
  "/images/insights/registration.png",
  "/images/insights/technology.png",
  "/images/insights/partnership.png",
];

const newsImages = [
  "/images/insights/exhibition.png",
  "/images/insights/hospital.png",
  "/images/insights/seminar.png",
];

const caseImages = [
  "/images/insights/imaging.png",
  "/images/insights/ivd.png",
  "/images/insights/technical.png",
];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

function AnimatedText({ text }: { text: string }) {
  const words = text.split(" ");
  let position = 0;

  return (
    <span aria-hidden="true">
      {words.map((word, wordIndex) => (
        <span
          key={`${word}-${wordIndex}`}
          className={styles.word}
        >
          {Array.from(word).map((letter, index) => (
            <span
              key={index}
              className={styles.letter}
              style={
                {
                  "--letter-index": position++,
                } as CSSProperties
              }
            >
              {letter}
            </span>
          ))}

          {wordIndex < words.length - 1 ? "\u00a0" : null}
        </span>
      ))}
    </span>
  );
}

function SectionGraphics() {
  return (
    <div className={styles.graphics} aria-hidden="true">
      <svg
        className={styles.topGraphic}
        viewBox="0 0 300 200"
        fill="none"
      >
        <path
          d="M0 0H270C215 32 176 82 115 119C71 146 31 154 0 158V0Z"
          fill="#18B185"
          fillOpacity=".035"
        />

        <path
          d="M0 0H205C162 45 102 75 0 96V0Z"
          fill="#18B185"
          fillOpacity=".045"
        />
      </svg>

      <svg
        className={styles.rightGraphic}
        viewBox="0 0 300 200"
        fill="none"
      >
        <path
          d="M300 0H185C131 30 78 70 105 111C132 151 229 160 300 176V0Z"
          fill="#18B185"
          fillOpacity=".045"
        />
      </svg>
    </div>
  );
}

function ArticleImage({
  item,
  fallback,
  className,
  sizes,
}: {
  item: InsightItem;
  fallback: string;
  className: string;
  sizes: string;
}) {
  return (
    <Image
      src={item.image?.url ?? fallback}
      alt={item.image?.alt ?? ""}
      fill
      sizes={sizes}
      unoptimized={item.image !== null}
      className={className}
    />
  );
}

function EmptyState({
  group,
  label,
}: {
  group: InsightGroup;
  label: string;
}) {
  if (group.items.length > 0) {
    return null;
  }

  return (
    <p role="status">
      {group.status === "unavailable"
        ? "Content is temporarily unavailable."
        : `No published ${label} yet.`}
    </p>
  );
}

export function InsightsView({
  blog,
  news,
  caseStudies,
}: InsightsViewProps) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;

    if (!section || !("IntersectionObserver" in window)) {
      return;
    }

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-insights-motion]",
      ),
    );

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    let observer: IntersectionObserver | null = null;

    function reset() {
      observer?.disconnect();

      targets.forEach((target) => {
        delete target.dataset.insightsState;
      });

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const target = entry.target as HTMLElement;

          if (entry.isIntersecting) {
            target.dataset.insightsState = "active";
          } else {
            delete target.dataset.insightsState;
          }
        });
      });

      targets.forEach((target) => observer?.observe(target));
    }

    reset();

    preference.addEventListener("change", reset);

    return () => {
      observer?.disconnect();

      preference.removeEventListener("change", reset);

      targets.forEach((target) => {
        delete target.dataset.insightsState;
      });
    };
  }, []);

  const featured = blog.items[0];

  return (
    <section
      ref={sectionRef}
      id="insights"
      className={styles.section}
      aria-labelledby="insights-heading"
    >
      <SectionGraphics />

      <div className={styles.container}>
        <header
          className={styles.heading}
          data-insights-motion="heading"
        >
          <div className={styles.eyebrow}>
            <span />
            Insights &amp; Resources
            <span />
          </div>

          <h2
            id="insights-heading"
            aria-label="Blog, News and Case Studies"
          >
            <AnimatedText text="Blog, News" />{" "}
            <span className={styles.highlight}>
              <AnimatedText text="& Case Studies" />
            </span>
          </h2>

          <p>
            Explore healthcare industry insights, company
            announcements and published project experiences.
          </p>
        </header>

        <div className={styles.editorialGrid}>
          <div
            className={styles.panelWrapper}
            data-insights-motion="panel"
          >
            <section
              className={`${styles.panel} ${styles.blogPanel}`}
              aria-labelledby="blog-panel-heading"
            >
              <div className={styles.panelHeader}>
                <div className={styles.panelIcon}>
                  <BookOpen size={27} aria-hidden="true" />
                </div>

                <div className={styles.panelHeading}>
                  <h3 id="blog-panel-heading">
                    Blog &amp; Insights
                  </h3>

                  <p>
                    Healthcare technology, regulation and market
                    access insights.
                  </p>
                </div>

                <Link href="/blog" className={styles.viewAll}>
                  View All Articles
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              <EmptyState group={blog} label="articles" />

              {featured && (
                <article className={styles.featured}>
                  <ArticleImage
                    item={featured}
                    fallback={blogImages[0]}
                    className={styles.featuredImage}
                    sizes="(max-width: 767px) 90vw, 46vw"
                  />

                  <div
                    className={styles.featuredOverlay}
                    aria-hidden="true"
                  />

                  <div className={styles.featuredContent}>
                    <div className={styles.meta}>
                      <span className={styles.featuredTag}>
                        Article
                      </span>

                      <time dateTime={featured.publishedAt}>
                        {formatDate(featured.publishedAt)}
                      </time>
                    </div>

                    <div className={styles.featuredBottom}>
                      <h4>{featured.title}</h4>

                      <Link
                        href={featured.href}
                        className={styles.featuredArrow}
                        aria-label={`Read ${featured.title}`}
                      >
                        <ArrowRight
                          size={18}
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                </article>
              )}

              <div className={styles.blogList}>
                {blog.items.slice(1).map((article, index) => (
                  <article
                    key={article.slug}
                    className={styles.blogRow}
                  >
                    <div className={styles.blogThumbnail}>
                      <ArticleImage
                        item={article}
                        fallback={blogImages[index + 1]}
                        className={styles.image}
                        sizes="200px"
                      />
                    </div>

                    <div className={styles.rowContent}>
                      <h4>
                        <Link
                          href={article.href}
                          className={styles.titleLink}
                        >
                          {article.title}
                        </Link>
                      </h4>

                      <time
                        className={styles.rowMeta}
                        dateTime={article.publishedAt}
                      >
                        {formatDate(article.publishedAt)}
                      </time>
                    </div>

                    <Link
                      href={article.href}
                      className={styles.circleArrow}
                      aria-label={`Read ${article.title}`}
                    >
                      <ArrowRight
                        size={16}
                        aria-hidden="true"
                      />
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          </div>

          <div
            className={styles.panelWrapper}
            data-insights-motion="panel"
            style={
              {
                "--panel-delay": "110ms",
              } as CSSProperties
            }
          >
            <section
              className={`${styles.panel} ${styles.newsPanel}`}
              aria-labelledby="news-panel-heading"
            >
              <div className={styles.panelHeader}>
                <div className={styles.panelIcon}>
                  <Megaphone size={27} aria-hidden="true" />
                </div>

                <div className={styles.panelHeading}>
                  <h3 id="news-panel-heading">Latest News</h3>

                  <p>
                    Company updates, industry announcements
                    and events.
                  </p>
                </div>

                <Link href="/news" className={styles.viewAll}>
                  View All News
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>

              <EmptyState group={news} label="news articles" />

              <div className={styles.newsList}>
                {news.items.map((article, index) => (
                  <article
                    key={article.slug}
                    className={styles.newsRow}
                  >
                    <div className={styles.newsThumbnail}>
                      <ArticleImage
                        item={article}
                        fallback={newsImages[index]}
                        className={styles.image}
                        sizes="240px"
                      />
                    </div>

                    <div className={styles.rowContent}>
                      <h4>
                        <Link
                          href={article.href}
                          className={styles.titleLink}
                        >
                          {article.title}
                        </Link>
                      </h4>

                      <time
                        className={styles.rowMeta}
                        dateTime={article.publishedAt}
                      >
                        {formatDate(article.publishedAt)}
                      </time>
                    </div>

                    <Link
                      href={article.href}
                      className={styles.circleArrow}
                      aria-label={`Read ${article.title}`}
                    >
                      <ArrowRight
                        size={16}
                        aria-hidden="true"
                      />
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>

        <div
          className={styles.caseWrapper}
          data-insights-motion="panel"
        >
          <section
            className={`${styles.panel} ${styles.casePanel}`}
            aria-labelledby="case-panel-heading"
          >
            <div className={styles.panelHeader}>
              <div className={styles.panelIcon}>
                <Layers size={29} aria-hidden="true" />
              </div>

              <div className={styles.panelHeading}>
                <h3 id="case-panel-heading">Case Studies</h3>

                <p>
                  Explore published healthcare projects and
                  professional experiences.
                </p>
              </div>

              <Link
                href="/case-studies"
                className={styles.viewAll}
              >
                View All Case Studies
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <EmptyState
              group={caseStudies}
              label="case studies"
            />

            <div className={styles.caseGrid}>
              {caseStudies.items.map((study, index) => (
                <article
                  key={study.slug}
                  className={styles.caseCard}
                  style={
                    {
                      "--card-index": index,
                    } as CSSProperties
                  }
                >
                  <div className={styles.caseImage}>
                    <ArticleImage
                      item={study}
                      fallback={caseImages[index]}
                      className={styles.image}
                      sizes="(max-width: 767px) 90vw, 30vw"
                    />
                  </div>

                  <div className={styles.caseBody}>
                    <div className={styles.caseContent}>
                      <h4>
                        <Link
                          href={study.href}
                          className={styles.titleLink}
                        >
                          {study.title}
                        </Link>
                      </h4>

                      <p>{study.summary}</p>

                      <time
                        className={styles.caseLabel}
                        dateTime={study.publishedAt}
                      >
                        {formatDate(study.publishedAt)}
                      </time>
                    </div>

                    <Link
                      href={study.href}
                      className={styles.circleArrow}
                      aria-label={`Read ${study.title}`}
                    >
                      <ArrowRight
                        size={17}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}