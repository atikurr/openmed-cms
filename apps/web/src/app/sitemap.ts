import type { MetadataRoute } from "next";

import { getPublicList, getPublicNewsList } from "@/lib/public/api";

import { absoluteUrl, isIndexingEnabled } from "@/lib/public/seo";

import {
  contentPath,
  publicRoutes,
  type PublicSection,
} from "@/lib/public/routes";

import { publicNewsPath } from "@/lib/public/news-contract";

/* =========================================================
   SITEMAP LIMITS
========================================================= */

const PAGE_SIZE = 24;

const MAX_PAGES = 250;

const MAX_URLS = 50000;

const sections = Object.keys(publicRoutes) as PublicSection[];

type SitemapPage = {
  data: {
    slug: string;
  }[];

  pagination: {
    totalPages: number;
  };
};

/* =========================================================
   COLLECT PUBLISHED CONTENT
========================================================= */

async function collectEntries(
  loadPage: (page: number) => Promise<SitemapPage>,
  createPath: (slug: string) => string,
): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];

  const first = await loadPage(1);

  const totalPages = first.pagination.totalPages;

  if (totalPages > MAX_PAGES) {
    throw new Error("Sitemap section capacity exceeded.");
  }

  function appendItems(items: SitemapPage["data"]) {
    for (const item of items) {
      entries.push({
        url: absoluteUrl(createPath(item.slug)),
      });
    }
  }

  appendItems(first.data);

  for (let page = 2; page <= totalPages; page++) {
    const result = await loadPage(page);

    appendItems(result.data);
  }

  return entries;
}

/* =========================================================
   CATALOG SITEMAP ENTRIES
========================================================= */

function getSectionEntries(
  section: PublicSection,
): Promise<MetadataRoute.Sitemap> {
  return collectEntries(
    (page) =>
      getPublicList(section, {
        page,
        limit: PAGE_SIZE,
      }),

    (slug) => contentPath(section, slug),
  );
}

/* =========================================================
   NEWS SITEMAP ENTRIES
========================================================= */

function getNewsEntries(): Promise<MetadataRoute.Sitemap> {
  return collectEntries(
    (page) =>
      getPublicNewsList({
        page,
        limit: PAGE_SIZE,
      }),

    publicNewsPath,
  );
}

/* =========================================================
   PUBLIC XML SITEMAP
========================================================= */

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexingEnabled()) {
    return [];
  }

  const entries: MetadataRoute.Sitemap = [
    {
      url: absoluteUrl("/"),
    },

    {
      url: absoluteUrl("/medical-device-registration"),
    },

    {
      url: absoluteUrl("/news"),
    },

    ...sections.map((section) => ({
      url: absoluteUrl(`/${section}`),
    })),
  ];

  function appendEntries(publishedEntries: MetadataRoute.Sitemap) {
    entries.push(...publishedEntries);

    if (entries.length > MAX_URLS) {
      throw new Error("Sitemap URL capacity exceeded.");
    }
  }

  for (const section of sections) {
    appendEntries(await getSectionEntries(section));
  }

  appendEntries(await getNewsEntries());

  /* -----------------------------------------------------
     REMOVE DUPLICATE URLS
  ----------------------------------------------------- */

  const unique = new Map<string, MetadataRoute.Sitemap[number]>();

  for (const entry of entries) {
    unique.set(entry.url, entry);
  }

  return Array.from(unique.values());
}
