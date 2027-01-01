
import "server-only";

import { cache } from "react";

import { getPublicList } from "./api";
import { contentPath } from "./routes";

import type { Announcement } from "@/components/public/breaking-news";

const MAX_ANNOUNCEMENTS = 5;

export const getAnnouncements = cache(
  async (): Promise<Announcement[]> => {
    try {
      const result = await getPublicList(
        "blog",
        {
          page: 1,
          limit: MAX_ANNOUNCEMENTS,
        },
      );

      return result.data
        .slice(0, MAX_ANNOUNCEMENTS)
        .map((item) => ({
          id: `blog-${item.slug}`,

          title: item.title.trim(),

          href: contentPath(
            "blog",
            item.slug,
          ),
        }))
        .filter(
          (item) => item.title.length > 0,
        );
    } catch {
      console.warn(
        "Public announcements are unavailable.",
      );

      return [];
    }
  },
);
