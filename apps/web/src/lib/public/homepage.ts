
import "server-only";

import { cache } from "react";

import { getPublicList } from "./api";

import type { PublicItem } from "./contract";

import {
  contentPath,
  type PublicSection,
} from "./routes";

const HOMEPAGE_LIMITS = {
  services: 12,
  technologies: 12,
  "market-access": 12,
  packages: 6,
  blog: 6,
  "case-studies": 6,
  academy: 12,
} as const satisfies Record<PublicSection, number>;

export type HomepageItem = PublicItem & {
  href: string;
};

export type HomepageSectionData =
  | {
      status: "ready";
      items: HomepageItem[];
      total: number;
    }
  | {
      status: "empty";
      items: [];
      total: 0;
    }
  | {
      status: "unavailable";
      items: [];
      total: null;
    };

export type HomepageData = {
  services: HomepageSectionData;
  technologies: HomepageSectionData;
  marketAccess: HomepageSectionData;
  packages: HomepageSectionData;
  blog: HomepageSectionData;
  caseStudies: HomepageSectionData;
  academy: HomepageSectionData;
};

export const getHomepageSection = cache(
  async (
    section: PublicSection,
  ): Promise<HomepageSectionData> => {
    try {
      const limit = HOMEPAGE_LIMITS[section];

      const result = await getPublicList(
        section,
        {
          page: 1,
          limit,
        },
      );

      const items: HomepageItem[] =
        result.data
          .slice(0, limit)
          .map((item) => ({
            ...item,

            href: contentPath(
              section,
              item.slug,
            ),
          }));

      if (items.length === 0) {
        if (result.pagination.total !== 0) {
          throw new Error(
            "Inconsistent homepage content response.",
          );
        }

        return {
          status: "empty",
          items: [],
          total: 0,
        };
      }

      return {
        status: "ready",
        items,
        total: result.pagination.total,
      };
    } catch {
      console.warn(
        `[Homepage] Public content unavailable: ${section}`,
      );

      return {
        status: "unavailable",
        items: [],
        total: null,
      };
    }
  },
);

export const getHomepageData = cache(
  async (): Promise<HomepageData> => {
    const [
      services,
      technologies,
      marketAccess,
      packages,
      blog,
      caseStudies,
      academy,
    ] = await Promise.all([
      getHomepageSection("services"),
      getHomepageSection("technologies"),
      getHomepageSection("market-access"),
      getHomepageSection("packages"),
      getHomepageSection("blog"),
      getHomepageSection("case-studies"),
      getHomepageSection("academy"),
    ]);

    return {
      services,
      technologies,
      marketAccess,
      packages,
      blog,
      caseStudies,
      academy,
    };
  },
);
