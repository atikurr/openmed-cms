
import type { NextConfig } from "next";

const indexingEnabled =
  process.env.NODE_ENV === "production" &&
  process.env.OPENMED_SITE_ORIGIN ===
    "https://www.openmedsolutions.com" &&
  process.env.OPENMED_INDEXING_ENABLED ===
    "true" &&
  (
    !process.env.VERCEL ||
    process.env.VERCEL_ENV === "production"
  );

/* =========================================================
   PRIVATE APPLICATION HEADERS
========================================================= */

const privateHeaders = [
  {
    key: "Referrer-Policy",

    value: "same-origin",
  },

  {
    key: "Cache-Control",

    value: "private, no-store",
  },

  {
    key: "X-Robots-Tag",

    value: "noindex, nofollow, noarchive",
  },
];

/* =========================================================
   NEXT.JS APPLICATION CONFIGURATION
========================================================= */

const nextConfig: NextConfig = {
  /* -----------------------------------------------------
     APPROVED IMAGE DELIVERY
  ----------------------------------------------------- */

  images: {
    unoptimized: true,

    remotePatterns: [
      {
        protocol: "https",

        hostname: "res.cloudinary.com",

        port: "",

        pathname: "/*/image/upload/**",

        search: "",
      },
    ],
  },

  /* -----------------------------------------------------
     RESPONSE SECURITY AND INDEXING
  ----------------------------------------------------- */

  async headers() {
    return [
      ...(!indexingEnabled
        ? [
            {
              source: "/:path*",

              headers: [
                {
                  key: "X-Robots-Tag",

                  value: "noindex, nofollow",
                },
              ],
            },
          ]
        : []),

      {
        source: "/admin/:path*",

        headers: privateHeaders,
      },

      {
        source: "/wp-admin/:path*",

        headers: privateHeaders,
      },

      {
        source: "/design-preview/:path*",

        headers: privateHeaders,
      },
    ];
  },

  /* -----------------------------------------------------
     APPLICATION RENDERING
  ----------------------------------------------------- */

  cacheComponents: true,

  partialPrefetching: true,

  /* -----------------------------------------------------
     CSS BUILD CONFIGURATION
  ----------------------------------------------------- */

  turbopack: {
    rules: {
      "*.css": {
        loaders: [
          "@tailwindcss/turbopack",
        ],

        as: "*.css",
      },
    },
  },
};

export default nextConfig;
