
import { cache, Suspense } from "react";
import type { Metadata } from "next";

import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowRight } from "lucide-react";

import { getPublicDetail } from "@/lib/public/api";

import {
  absoluteUrl,
  createPublicMetadata,
} from "@/lib/public/seo";

import {
  contentPath,
  isPublicSection,
  publicRoutes,
} from "@/lib/public/routes";

import { RichText } from "@/components/public/rich-text";
import { CatalogDetails } from "@/components/public/catalog-details";

import styles from "@/components/public/site.module.scss";
import catalog from "@/components/public/catalog.module.scss";

type Props = {
  params: Promise<{
    section: string;
    slug: string;
  }>;
};

const loadContent = cache(
  async (
    section: string,
    slug: string,
  ) => {
    if (
      !isPublicSection(section) ||
      slug.length > 160 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      notFound();
    }

    const item = await getPublicDetail(
      section,
      slug,
    );

    if (!item) {
      notFound();
    }

    return {
      section,
      config: publicRoutes[section],
      item,
    };
  },
);

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { section, slug } = await params;

  const content = await loadContent(
    section,
    slug,
  );

  const { item } = content;

  const isArticle =
    content.section === "blog" ||
    content.section === "case-studies";

  return createPublicMetadata({
    title: item.title,

    description: item.summary,

    path: contentPath(
      content.section,
      item.slug,
    ),

    type: isArticle
      ? "article"
      : "website",

    publishedAt: isArticle
      ? item.publishedAt
      : undefined,
  });
}

function BreadcrumbSchema({
  section,
  sectionTitle,
  title,
  path,
}: {
  section: string;
  sectionTitle: string;
  title: string;
  path: string;
}) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",

    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: absoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: sectionTitle,
        item: absoluteUrl(`/${section}`),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: title,
        item: absoluteUrl(path),
      },
    ],
  };

  const serialized = JSON.stringify(
    schema,
  ).replace(/</g, "\\u003c");

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serialized,
      }}
    />
  );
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

async function DetailContent({
  params,
}: Props) {
  const { section, slug } = await params;

  const content = await loadContent(
    section,
    slug,
  );

  const { config, item } = content;

  const path = contentPath(
    content.section,
    item.slug,
  );

  return (
    <>
      <BreadcrumbSchema
        section={content.section}
        sectionTitle={config.title}
        title={item.title}
        path={path}
      />

      <section className={styles.pageHero}>
        <div className={styles.container}>
          <nav
            className={styles.breadcrumb}
            aria-label="Breadcrumb"
          >
            <Link href="/">Home</Link>

            <span aria-hidden="true">/</span>

            <Link href={`/${content.section}`}>
              {config.title}
            </Link>

            <span aria-hidden="true">/</span>

            <span aria-current="page">
              {item.title}
            </span>
          </nav>

          <div
            className={styles.pageHeroContent}
          >
            <span className={styles.eyebrow}>
              {config.title}
            </span>

            <h1>{item.title}</h1>

            {item.summary && (
              <p>{item.summary}</p>
            )}
          </div>
        </div>
      </section>

      <section
        className={catalog.catalogSection}
        aria-label="Content details"
      >
        <div className={styles.container}>
          <article
            className={catalog.detailArticle}
          >
            <RichText
              document={item.body}
              className={catalog.richText}
            />
          </article>

          <CatalogDetails
            details={item.details}
          />
        </div>
      </section>

      {item.includedPrograms &&
        item.includedPrograms.length > 0 && (
          <section
            className={catalog.catalogSection}
          >
            <div className={styles.container}>
              <div
                className={styles.sectionHeading}
              >
                <h2>Included Programs</h2>
              </div>

              <div className={styles.programGrid}>
                {item.includedPrograms.map(
                  (program) => (
                    <article
                      key={`${program.key}-${program.slug}`}
                      className={styles.programCard}
                    >
                      <span>
                        Program {program.key}
                      </span>

                      <h3>{program.title}</h3>

                      <p>{program.module}</p>
                    </article>
                  ),
                )}
              </div>
            </div>
          </section>
        )}

      {item.relatedServices.length > 0 && (
        <section
          className={catalog.catalogSection}
        >
          <div className={styles.container}>
            <div
              className={styles.sectionHeading}
            >
              <h2>Related Services</h2>
            </div>

            <div className={catalog.catalogGrid}>
              {item.relatedServices.map(
                (service) => (
                  <article
                    key={service.slug}
                    className={catalog.catalogCard}
                  >
                    <h3>{service.title}</h3>

                    <Link
                      href={contentPath(
                        "services",
                        service.slug,
                      )}
                      className={catalog.cardLink}
                      aria-label={
                        `Read more about ${service.title}`
                      }
                    >
                      Read more

                      <ArrowRight
                        size={16}
                        aria-hidden="true"
                      />
                    </Link>
                  </article>
                ),
              )}
            </div>
          </div>
        </section>
      )}

      <section
        className={styles.contactSection}
      >
        <div className={styles.container}>
          <div className={styles.contactInner}>
            <div>
              <h2>How Can We Help?</h2>

              <p>
                Contact OpenMed Solutions to
                learn more about our services
                and professional support.
              </p>
            </div>

            <Link
              href="/#contact"
              className={styles.primaryButton}
            >
              Contact Us

              <ArrowRight
                size={16}
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default function PublicDetailPage(
  props: Props,
) {
  return (
    <Suspense fallback={<LoadingState />}>
      <DetailContent {...props} />
    </Suspense>
  );
}
