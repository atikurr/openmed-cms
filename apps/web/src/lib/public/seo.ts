
import "server-only";

import type { Metadata } from "next";

const SITE_NAME = "OpenMed Solutions";

const PRODUCTION_ORIGIN =
  "https://www.openmedsolutions.com";

export function getSiteOrigin(): URL {
  const configured =
    process.env.OPENMED_SITE_ORIGIN;

  if (
    !configured &&
    process.env.NODE_ENV === "development"
  ) {
    return new URL("http://localhost:3000");
  }

  if (!configured) {
    throw new Error(
      "Site origin is not configured.",
    );
  }

  const url = new URL(configured);

  if (
    url.origin !== configured ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Invalid site origin.",
    );
  }

  if (
    process.env.NODE_ENV === "production" &&
    (
      url.protocol !== "https:" ||
      [
        "localhost",
        "127.0.0.1",
        "[::1]",
      ].includes(url.hostname)
    )
  ) {
    throw new Error(
      "Invalid production site origin.",
    );
  }

  if (
    !["http:", "https:"].includes(
      url.protocol,
    )
  ) {
    throw new Error(
      "Unsupported site protocol.",
    );
  }

  return url;
}

export function isIndexingEnabled(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.OPENMED_SITE_ORIGIN ===
      PRODUCTION_ORIGIN &&
    process.env.OPENMED_INDEXING_ENABLED ===
      "true" &&
    (
      !process.env.VERCEL ||
      process.env.VERCEL_ENV === "production"
    )
  );
}

export function absoluteUrl(
  path: string,
): string {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\")
  ) {
    throw new Error(
      "Invalid public page path.",
    );
  }

  const origin = getSiteOrigin();

  const url = new URL(path, origin);

  if (
    url.origin !== origin.origin ||
    url.hash
  ) {
    throw new Error(
      "Invalid canonical URL.",
    );
  }

  return url.toString();
}

type PublicMetadataOptions = {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  publishedAt?: string;
};

export function createPublicMetadata({
  title,
  description,
  path,
  type = "website",
  publishedAt,
}: PublicMetadataOptions): Metadata {
  const canonical = absoluteUrl(path);

  const cleanTitle =
    title.trim() || SITE_NAME;

  const cleanDescription = description
    .replace(/\s+/g, " ")
    .trim();

  const socialTitle =
    cleanTitle === SITE_NAME
      ? SITE_NAME
      : `${cleanTitle} | ${SITE_NAME}`;

  const indexable = isIndexingEnabled();

  const socialMetadata = {
    title: socialTitle,
    description: cleanDescription,
    url: canonical,
    siteName: SITE_NAME,
    locale: "en_BD",
  };

  return {
    title: cleanTitle,

    description: cleanDescription,

    alternates: {
      canonical,
    },

    robots: {
      index: indexable,
      follow: indexable,
    },

    openGraph:
      type === "article"
        ? {
            ...socialMetadata,
            type: "article",
            publishedTime: publishedAt,
          }
        : {
            ...socialMetadata,
            type: "website",
          },

    twitter: {
      card: "summary",
      title: socialTitle,
      description: cleanDescription,
    },
  };
}
