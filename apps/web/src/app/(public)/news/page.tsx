import { Suspense } from "react";

import type { Metadata } from "next";

import Image from "next/image";
import Link from "next/link";

import { notFound } from "next/navigation";

import { ArrowRight } from "lucide-react";

import { getPublicNewsList } from "@/lib/public/api";

import { publicNewsPath } from "@/lib/public/news-contract";

import { createPublicMetadata } from "@/lib/public/seo";

import styles from "@/components/public/site.module.scss";
import catalog from "@/components/public/catalog.module.scss";
import news from "@/components/public/public-news.module.scss";

type Props = {
  searchParams: Promise<{
    page?: string | string[];
  }>;
};

/* =========================================================
   PAGINATION VALIDATION
========================================================= */

function parsePage(value: string | string[] | undefined) {
  if (value === undefined) {
    return 1;
  }

  if (
    typeof value !== "string" ||
    !/^[1-9][0-9]{0,5}$/.test(value)
  ) {
    notFound();
  }

  const page = Number(value);

  if (!Number.isSafeInteger(page) || page > 10000) {
    notFound();
  }

  return page;
}

function pagePath(page: number) {
  return page === 1
    ? "/news"
    : `/news?page=${page}`;
}

function publicationDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

/* =========================================================
   NEWS SEO
========================================================= */

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const page = parsePage((await searchParams).page);

  return createPublicMetadata({
    title:
      page === 1
        ? "Latest News"
        : `Latest News - Page ${page}`,

    description:
      "Company updates, healthcare industry announcements and the latest news from OpenMed Solutions.",

    path: pagePath(page),

    type: "website",
  });
}

function LoadingState() {
  return (
    <div className={styles.container}>
      <div
        className={catalog.state}
        role="status"
      >
        Loading latest news...
      </div>
    </div>
  );
}

/* =========================================================
   PUBLISHED NEWS LIST
========================================================= */

async function NewsList({
  searchParams,
}: Props) {
  const page = parsePage((await searchParams).page);

  const { data, pagination } =
    await getPublicNewsList({
      page,
      limit: 12,
    });

  if (page > Math.max(1, pagination.totalPages)) {
    notFound();
  }

  return (
    <section
      className={catalog.catalogSection}
      aria-label="Published news"
    >
      <div className={styles.container}>
        {data.length === 0 ? (
          <div className={catalog.state}>
            <h2>No published news</h2>

            <p>
              Please check back for the latest company
              and industry updates.
            </p>

            <div className={catalog.stateActions}>
              <Link
                href="/"
                className={styles.primaryButton}
              >
                Return to Homepage
              </Link>
            </div>
          </div>
        ) : (
          <div className={catalog.catalogGrid}>
            {data.map((item) => (
              <article
                key={item.slug}
                className={catalog.catalogCard}
              >
                {item.featuredImage && (
                  <div className={news.cardImage}>
                    <Image
                      src={item.featuredImage.url}
                      alt={item.featuredImage.alt ?? ""}
                      fill
                      unoptimized
                      sizes="(max-width: 767px) 90vw, 33vw"
                      className={news.image}
                    />
                  </div>
                )}

                <time
                  className={news.date}
                  dateTime={item.publishedAt}
                >
                  {publicationDate(item.publishedAt)}
                </time>

                <h2>{item.title}</h2>

                <p>{item.summary}</p>

                <Link
                  href={publicNewsPath(item.slug)}
                  className={catalog.cardLink}
                  aria-label={`Read more about ${item.title}`}
                >
                  Read more

                  <ArrowRight
                    size={16}
                    aria-hidden="true"
                  />
                </Link>
              </article>
            ))}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <nav
            className={catalog.pagination}
            aria-label="News pagination"
          >
            <p className={catalog.pageInfo}>
              Page {page} of {pagination.totalPages}
            </p>

            <div className={catalog.pageActions}>
              {page > 1 && (
                <Link
                  href={pagePath(page - 1)}
                  className={styles.secondaryButton}
                  rel="prev"
                >
                  Previous
                </Link>
              )}

              {page < pagination.totalPages &&
                page < 10000 && (
                  <Link
                    href={pagePath(page + 1)}
                    className={styles.primaryButton}
                    rel="next"
                  >
                    Next
                    <ArrowRight
                      size={16}
                      aria-hidden="true"
                    />
                  </Link>
                )}
            </div>
          </nav>
        )}
      </div>
    </section>
  );
}

/* =========================================================
   PUBLIC NEWS PAGE
========================================================= */

export default function NewsPage(props: Props) {
  return (
    <>
      <section className={styles.pageHero}>
        <div className={styles.container}>
          <nav
            className={styles.breadcrumb}
            aria-label="Breadcrumb"
          >
            <Link href="/">Home</Link>

            <span aria-hidden="true">/</span>

            <span aria-current="page">News</span>
          </nav>

          <div className={styles.pageHeroContent}>
            <span className={styles.eyebrow}>
              OpenMed Solutions
            </span>

            <h1>Latest News</h1>

            <p>
              Company updates, healthcare industry
              announcements and upcoming developments.
            </p>
          </div>
        </div>
      </section>

      <Suspense fallback={<LoadingState />}>
        <NewsList {...props} />
      </Suspense>
    </>
  );
}