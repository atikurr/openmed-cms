
"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  ArrowRight,
  BookOpen,
  Layers,
  Megaphone,
} from "lucide-react";

import styles from "./insights.module.scss";

const articles = [
  {
    id: "registration",
    title: "Medical Device Registration in Bangladesh: A Practical Guide",
    image: "/images/insights/registration.png",
    category: "Regulatory",
    alt: "Laboratory professional working with a microscope",
  },
  {
    id: "technology",
    title: "Key Healthcare Technology Trends in Bangladesh",
    image: "/images/insights/technology.png",
    category: "Technology",
    alt: "Modern healthcare diagnostic technology",
  },
  {
    id: "partnership",
    title: "How Manufacturers Can Build a Sustainable Presence in Bangladesh",
    image: "/images/insights/partnership.png",
    category: "Market Access",
    alt: "Healthcare business professionals discussing a partnership",
  },
] as const;

const newsTopics = [
  {
    id: "exhibition",
    title: "Healthcare Exhibitions & Industry Events",
    image: "/images/insights/exhibition.png",
    category: "Events",
    alt: "Healthcare technology exhibition",
  },
  {
    id: "hospital",
    title: "Hospital Technology & Industry Developments",
    image: "/images/insights/hospital.png",
    category: "Updates",
    alt: "Modern hospital building",
  },
  {
    id: "seminar",
    title: "Medical Device Regulation & Industry Seminars",
    image: "/images/insights/seminar.png",
    category: "Regulatory",
    alt: "Healthcare industry seminar",
  },
] as const;

const caseStudyTopics = [
  {
    id: "imaging",
    title: "Hospital Imaging Setup Support",
    description:
      "Planning, equipment coordination and commissioning support.",
    image: "/images/insights/imaging.png",
    alt: "Hospital diagnostic imaging equipment",
  },
  {
    id: "ivd",
    title: "IVD Market Entry",
    description:
      "Registration, market access and distribution support.",
    image: "/images/insights/ivd.png",
    alt: "Laboratory diagnostic sample testing",
  },
  {
    id: "technical",
    title: "After-Sales Support Model",
    description:
      "Installation, training and ongoing technical support.",
    image: "/images/insights/technical.png",
    alt: "Technical professionals inspecting medical equipment",
  },
] as const;

function AnimatedText({ text }: { text: string }) {
  let letterIndex = 0;

  return (
    <span aria-hidden="true">
      {text.split(" ").map((word, wordIndex) => (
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
                  "--letter-index": letterIndex++,
                } as CSSProperties
              }
            >
              {letter}
            </span>
          ))}

          {wordIndex < text.split(" ").length - 1
            ? "\u00a0"
            : null}
        </span>
      ))}
    </span>
  );
}

function SectionGraphics() {
  return (
    <div
      className={styles.graphics}
      aria-hidden="true"
    >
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

        <path
          d="M300 0H231C176 42 154 72 180 104C204 134 255 143 300 146V0Z"
          fill="#18B185"
          fillOpacity=".035"
        />
      </svg>
    </div>
  );
}

export function Insights() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = sectionRef.current;

    if (
      !element ||
      !("IntersectionObserver" in window)
    ) {
      return;
    }

    const section: HTMLElement = element;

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

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.insightsState = "active";
            } else {
              delete target.dataset.insightsState;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px",
        },
      );

      targets.forEach((target) => {
        observer?.observe(target);
      });
    }

    reset();

    preference.addEventListener("change", reset);

    return () => {
      observer?.disconnect();

      preference.removeEventListener(
        "change",
        reset,
      );

      targets.forEach((target) => {
        delete target.dataset.insightsState;
      });
    };
  }, []);

  const featured = articles[0];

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
            aria-label="Blog, News, Case Studies and FAQ"
          >
            <AnimatedText text="Blog, News, Case Studies" />

            {" "}

            <span className={styles.highlight}>
              <AnimatedText text="& FAQ" />
            </span>
          </h2>

          <p>
            Expert insights, market updates, healthcare
            project resources and answers to your most
            common questions about healthcare business
            in Bangladesh.
          </p>
        </header>

        <div className={styles.editorialGrid}>
          {/* Blog and insights */}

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
                  <BookOpen
                    size={27}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>

                <div className={styles.panelHeading}>
                  <h3 id="blog-panel-heading">
                    Blog &amp; Insights
                  </h3>

                  <p>
                    Expert articles on healthcare
                    technology, regulatory updates,
                    market access and industry trends.
                  </p>
                </div>

                <Link
                  href="/blog"
                  className={styles.viewAll}
                >
                  View All Articles
                  <ArrowRight
                    size={15}
                    aria-hidden="true"
                  />
                </Link>
              </div>

              <article className={styles.featured}>
                <Image
                  src={featured.image}
                  alt={featured.alt}
                  fill
                  sizes="(max-width: 767px) 90vw, 46vw"
                  quality={85}
                  className={styles.featuredImage}
                />

                <div
                  className={styles.featuredOverlay}
                  aria-hidden="true"
                />

                <div className={styles.featuredContent}>
                  <div className={styles.meta}>
                    <span className={styles.featuredTag}>
                      {featured.category}
                    </span>

                    <span>Article topic</span>
                  </div>

                  <div className={styles.featuredBottom}>
                    <h4>{featured.title}</h4>

                    <Link
                      href="/blog"
                      className={styles.featuredArrow}
                      aria-label="Explore regulatory articles"
                    >
                      <ArrowRight
                        size={18}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              </article>

              <div className={styles.blogList}>
                {articles.slice(1).map((article) => (
                  <article
                    key={article.id}
                    className={styles.blogRow}
                  >
                    <div className={styles.blogThumbnail}>
                      <Image
                        src={article.image}
                        alt={article.alt}
                        fill
                        sizes="200px"
                        quality={80}
                        className={styles.image}
                      />
                    </div>

                    <div className={styles.rowContent}>
                      <h4>{article.title}</h4>

                      <span className={styles.rowMeta}>
                        {article.category}
                      </span>
                    </div>

                    <Link
                      href="/blog"
                      className={styles.circleArrow}
                      aria-label={`Explore ${article.category} articles`}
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

          {/* News */}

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
                  <Megaphone
                    size={27}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>

                <div className={styles.panelHeading}>
                  <h3 id="news-panel-heading">
                    Latest News
                  </h3>

                  <p>
                    Company updates, industry
                    announcements, exhibitions and
                    upcoming events.
                  </p>
                </div>

                <Link
                  href="/news"
                  className={styles.viewAll}
                >
                  View All News
                  <ArrowRight
                    size={15}
                    aria-hidden="true"
                  />
                </Link>
              </div>

              <div className={styles.newsList}>
                {newsTopics.map((news) => (
                  <article
                    key={news.id}
                    className={styles.newsRow}
                  >
                    <div className={styles.newsThumbnail}>
                      <Image
                        src={news.image}
                        alt={news.alt}
                        fill
                        sizes="240px"
                        quality={80}
                        className={styles.image}
                      />
                    </div>

                    <div className={styles.rowContent}>
                      <h4>
                        <Link
                          href="/news"
                          className={styles.titleLink}
                        >
                          {news.title}
                        </Link>
                      </h4>

                      <span className={styles.rowMeta}>
                        News topic
                      </span>
                    </div>

                    <span
                      className={styles.newsTag}
                      data-category={news.category}
                    >
                      {news.category}
                    </span>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* Case studies */}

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
                <Layers
                  size={29}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </div>

              <div className={styles.panelHeading}>
                <h3 id="case-panel-heading">
                  Case Studies
                </h3>

                <p>
                  Explore healthcare project and market
                  entry support scenarios.
                </p>
              </div>

              <Link
                href="/case-studies"
                className={styles.viewAll}
              >
                View All Case Studies

                <ArrowRight
                  size={15}
                  aria-hidden="true"
                />
              </Link>
            </div>

            <div className={styles.caseGrid}>
              {caseStudyTopics.map((study, index) => (
                <article
                  key={study.id}
                  className={styles.caseCard}
                  style={
                    {
                      "--card-index": index,
                    } as CSSProperties
                  }
                >
                  <div className={styles.caseImage}>
                    <Image
                      src={study.image}
                      alt={study.alt}
                      fill
                      sizes="(max-width: 767px) 90vw, 30vw"
                      quality={85}
                      className={styles.image}
                    />
                  </div>

                  <div className={styles.caseBody}>
                    <div className={styles.caseContent}>
                      <h4>{study.title}</h4>

                      <p>{study.description}</p>

                      <span className={styles.caseLabel}>
                        Illustrative scenario
                      </span>
                    </div>

                    <Link
                      href="/case-studies"
                      className={styles.circleArrow}
                      aria-label={`Explore ${study.title} resources`}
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
