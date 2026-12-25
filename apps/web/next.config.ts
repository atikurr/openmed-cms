
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Bypass the Next.js image optimization endpoint.
    // Serve existing public images directly.
    unoptimized: true,
  },

  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },

  cacheComponents: true,
  partialPrefetching: true,

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
