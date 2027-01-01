
import { Suspense } from "react";
import type { Metadata } from "next";

import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowRight } from "lucide-react";

import { getPublicList } from "@/lib/public/api";
import { createPublicMetadata } from "@/lib/public/seo";

import {
  contentPath,
  isPublicSection,
  publicRoutes,
  type PublicSection,
} from "@/lib/public/routes";

import styles from "@/components/public/site.module.scss";
import catalog from "@/components/public/catalog.module.scss";

type Props = {
  params: Promise<{
    section: string;
  }>;

  searchParams: Promise<{
    page?: string | string[];
  }>;
};

export function generateStaticParams() {
  return Object.keys(publicRoutes).map(
    (section) => ({
      section,
    }),
  );
}

function parsePage(
  value: string | string[] | undefined,
): number {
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

  if (
    !Number.isSafeInteger(page) ||
    page > 10000
  ) {
    notFound();
  }

  return page;
}

function pagePath(
  section: PublicSection,
  page: number,
): string {
  return page === 1
    ? `/${section}`
    : `/${section}?page=${page}`;
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { section } = await params;

  if (!isPublicSection(section)) {
    notFound();
  }

  const query = await searchParams;
  const page = parsePage(query.page);

  const config = publicRoutes[section];

  const title =
    page === 1
      ? config.title
      : `${config.title} - Page ${page}`;

  const description =
    page === 1
      ? config.description
      : `${config.description} Page ${page}.`;

  return createPublicMetadata({
    title,
    description,
    path: pagePath(section, page),
    type: "website",
  });
}

function LoadingState() {
  return (
    <div className={styles.container}>
      <div
        className={catalog.state}
        role="status"
        aria-live="polite"
      >
        <p>Loading published content...</p>
      </div>
    </div>
  );
}

async function ContentList({
  section,
  searchParams,
}: {
  section: PublicSection;
  searchParams: Props["searchParams"];
}) {
  const query = await searchParams;

  const page = parsePage(query.page);

  const result = await getPublicList(
    section,
    {
      page,
      limit: 12,
    },
  );

  const { data, pagination } = result;

  if (
    page >
    Math.max(1, pagination.totalPages)
  ) {
    notFound();
  }

  return (
    <section
      className={catalog.catalogSection}
      aria-label="Published content"
    >
      <div className={styles.container}>
        {data.length === 0 ? (
          <div className={catalog.state}>
            <h2>No Published Content</h2>

            <p>
              No published content is currently
              available. Please check back later.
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
                <h2>{item.title}</h2>

                <p>{item.summary}</p>

                <Link
                  href={contentPath(
                    section,
                    item.slug,
                  )}
                  className={catalog.cardLink}
                  aria-label={
                    `Read more about ${item.title}`
                  }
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
            aria-label="Content pagination"
          >
            <p className={catalog.pageInfo}>
              Page {page} of{" "}
              {pagination.totalPages}
            </p>

            <div className={catalog.pageActions}>
              {page > 1 && (
                <Link
                  href={pagePath(
                    section,
                    page - 1,
                  )}
                  className={
                    styles.secondaryButton
                  }
                  rel="prev"
                >
                  Previous
                </Link>
              )}

              {page < pagination.totalPages &&
                page < 10000 && (
                  <Link
                    href={pagePath(
                      section,
                      page + 1,
                    )}
                    className={
                      styles.primaryButton
                    }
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

async function SectionContent({
  params,
  searchParams,
}: Props) {
  const { section } = await params;

  if (!isPublicSection(section)) {
    notFound();
  }

  const config = publicRoutes[section];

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

            <span aria-current="page">
              {config.title}
            </span>
          </nav>

          <div
            className={styles.pageHeroContent}
          >
            <span className={styles.eyebrow}>
              OpenMed Solutions
            </span>

            <h1>{config.title}</h1>

            <p>{config.description}</p>
          </div>
        </div>
      </section>

      <Suspense fallback={<LoadingState />}>
        <ContentList
          section={section}
          searchParams={searchParams}
        />
      </Suspense>
    </>
  );
}

export default function PublicSectionPage(
  props: Props,
) {
  return (
    <Suspense fallback={<LoadingState />}>
      <SectionContent {...props} />
    </Suspense>
  );
}
