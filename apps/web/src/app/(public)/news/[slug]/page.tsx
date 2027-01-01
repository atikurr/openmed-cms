import { cache, Suspense } from "react";

import type { Metadata } from "next";

import Image from "next/image";
import Link from "next/link";

import { notFound } from "next/navigation";

import { ArrowRight } from "lucide-react";

import { getPublicNewsDetail } from "@/lib/public/api";

import {
  publicNewsPath,
  publicNewsSlug,
  type PublicNewsDetail,
} from "@/lib/public/news-contract";

import {
  absoluteUrl,
  createPublicMetadata,
} from "@/lib/public/seo";

import { RichText } from "@/components/public/rich-text";

import styles from "@/components/public/site.module.scss";
import catalog from "@/components/public/catalog.module.scss";
import news from "@/components/public/public-news.module.scss";

type Props = {
  params: Promise<{
    slug: string;
  }>;
};

/* =========================================================
   LOAD PUBLISHED NEWS
========================================================= */

const loadNews = cache(async (slug: string) => {
  const parsed = publicNewsSlug.safeParse(slug);

  if (!parsed.success) {
    notFound();
  }

  const article = await getPublicNewsDetail(parsed.data);

  if (!article) {
    notFound();
  }

  return article;
});

/* =========================================================
   DYNAMIC NEWS METADATA
========================================================= */

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { slug } = await params;

  const article = await loadNews(slug);

  return createPublicMetadata({
    title: article.title,

    description: article.summary,

    path: publicNewsPath(article.slug),

    type: "article",

    publishedAt: article.publishedAt,
  });
}

/* =========================================================
   NEWS STRUCTURED DATA
========================================================= */

function NewsSchema({
  article,
}: {
  article: PublicNewsDetail;
}) {
  const path = publicNewsPath(article.slug);

  const schema = {
    "@context": "https://schema.org",

    "@graph": [
      {
        "@type": "NewsArticle",

        headline: article.title,

        description: article.summary,

        datePublished: article.publishedAt,

        mainEntityOfPage: absoluteUrl(path),

        ...(article.featuredImage
          ? {
              image: [article.featuredImage.url],
            }
          : {}),
      },

      {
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
            name: "News",
            item: absoluteUrl("/news"),
          },

          {
            "@type": "ListItem",
            position: 3,
            name: article.title,
            item: absoluteUrl(path),
          },
        ],
      },
    ],
  };

  const serialized = JSON.stringify(schema).replace(
    /</g,
    "\\u003c",
  );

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
      >
        Loading published news...
      </div>
    </div>
  );
}

/* =========================================================
   NEWS ARTICLE
========================================================= */

async function NewsContent({
  params,
}: Props) {
  const { slug } = await params;

  const article = await loadNews(slug);

  const published = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "Asia/Dhaka",
  }).format(new Date(article.publishedAt));

  return (
    <>
      <NewsSchema article={article} />

      <section className={styles.pageHero}>
        <div className={styles.container}>
          <nav
            className={styles.breadcrumb}
            aria-label="Breadcrumb"
          >
            <Link href="/">Home</Link>

            <span aria-hidden="true">/</span>

            <Link href="/news">News</Link>

            <span aria-hidden="true">/</span>

            <span aria-current="page">
              {article.title}
            </span>
          </nav>

          <div className={styles.pageHeroContent}>
            <span className={styles.eyebrow}>
              Latest News
            </span>

            <h1>{article.title}</h1>

            <p>{article.summary}</p>

            <time
              className={news.date}
              dateTime={article.publishedAt}
            >
              Published {published}
            </time>
          </div>
        </div>
      </section>

      <section className={catalog.catalogSection}>
        <div className={styles.container}>
          <article className={catalog.detailArticle}>
            {article.featuredImage && (
              <figure className={news.articleFigure}>
                <div className={news.articleImage}>
                  <Image
                    src={article.featuredImage.url}
                    alt={article.featuredImage.alt ?? ""}
                    width={article.featuredImage.width ?? 1200}
                    height={article.featuredImage.height ?? 675}
                    unoptimized
                    sizes="(max-width: 767px) 92vw, 1000px"
                    className={news.articlePhoto}
                  />
                </div>

                {article.featuredImage.caption && (
                  <figcaption>
                    {article.featuredImage.caption}
                  </figcaption>
                )}
              </figure>
            )}

            <RichText
              document={article.body}
              className={catalog.richText}
            />

            <Link
              href="/news"
              className={catalog.cardLink}
            >
              All News

              <ArrowRight
                size={16}
                aria-hidden="true"
              />
            </Link>
          </article>
        </div>
      </section>

      <section className={styles.contactSection}>
        <div className={styles.container}>
          <div className={styles.contactInner}>
            <div>
              <h2>How Can We Help?</h2>

              <p>
                Contact OpenMed Solutions for more
                information.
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

export default function NewsArticlePage(
  props: Props,
) {
  return (
    <Suspense fallback={<LoadingState />}>
      <NewsContent {...props} />
    </Suspense>
  );
}