
import type { MetadataRoute } from "next";

import {
  absoluteUrl,
  isIndexingEnabled,
} from "@/lib/public/seo";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexingEnabled()) {
    return {
      rules: {
        userAgent: "*",
        allow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",

      allow: "/",

      disallow: [
        "/api/",
      ],
    },

    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
