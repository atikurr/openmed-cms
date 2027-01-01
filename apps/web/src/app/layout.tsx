import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";

import {
  getSiteOrigin,
  isIndexingEnabled,
} from "@/lib/public/seo";

import "./globals.css";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--interface",
  weight: "100 900",
  display: "swap",
});

const poppins = localFont({
  src: "../../node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2",
  variable: "--heading",
  weight: "600",
  display: "swap",
});

const SITE_NAME = "OpenMed Solutions";

const SITE_DESCRIPTION =
  "Healthcare technology, medical device market access and professional support services in Bangladesh.";

export function generateMetadata(): Metadata {
  const indexable = isIndexingEnabled();

  return {
    metadataBase: getSiteOrigin(),

    applicationName: SITE_NAME,

    title: {
      default: SITE_NAME,
      template: `%s | ${SITE_NAME}`,
    },

    description: SITE_DESCRIPTION,

    robots: {
      index: indexable,
      follow: indexable,
    },

    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
      locale: "en_BD",
    },

    twitter: {
      card: "summary",
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
    },

    formatDetection: {
      telephone: false,
      address: false,
      email: false,
    },
  };
}

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${poppins.variable} h-full antialiased`}
    >
      <body
        className="min-h-full flex flex-col"
        suppressHydrationWarning
      >
        {process.env.NODE_ENV === "development" && (
          <Script id="strip-bis" strategy="beforeInteractive">
            {`
              (() => {
                const attr = 'bis_skin_checked';
                const strip = () => document
                  .querySelectorAll('[' + attr + ']')
                  .forEach((el) => el.removeAttribute(attr));
                const observer = new MutationObserver(strip);
                observer.observe(document.documentElement, {
                  subtree: true,
                  childList: true,
                  attributes: true,
                  attributeFilter: [attr],
                });
                strip();
                window.addEventListener('load', () =>
                  setTimeout(() => observer.disconnect(), 1000)
                );
              })();
            `}
          </Script>
        )}
        {children}
      </body>
    </html>
  );
}