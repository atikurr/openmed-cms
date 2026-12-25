import type { Metadata } from "next";
import localFont from "next/font/local";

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

export const metadata: Metadata = {
  title: {
    default: "OpenMed Solutions",
    template: "%s | OpenMed Solutions",
  },
  description:
    "Healthcare technology, medical device market access and professional support services in Bangladesh.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${poppins.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
