
import type { Metadata } from "next";

import {
  absoluteUrl,
  createPublicMetadata,
} from "@/lib/public/seo";

// Temporarily disabled CMS data fetching.
// import { getHomepageSection } from "@/lib/public/homepage";

import { Hero } from "@/components/public/hero";
import { Registration } from "@/components/public/registration";

// Temporarily disabled homepage sections.
// import { HomeServices } from "@/components/public/home-services";
// import { Technologies } from "@/components/public/technologies";

import { Manufacturers } from "@/components/public/manufacturers";
import { MarketAccess } from "@/components/public/market-access";
import { ServicePackages } from "@/components/public/service-packages";
import { TradersEpc } from "@/components/public/traders-epc";
import { WhyOpenmed } from "@/components/public/why-openmed";
import { OtherServices } from "@/components/public/other-services";
import { Insights } from "@/components/public/insights";
import { Faq } from "@/components/public/faq";
import { Contact } from "@/components/public/contact";
import { WhatsApp } from "@/components/public/whatsapp";
import { PromotionPopup } from "@/components/public/promotion-popup";

const SITE_NAME = "OpenMed Solutions";

const HOME_TITLE =
  "OpenMed Solutions | Healthcare Technology & Market Access";

const HOME_DESCRIPTION =
  "Explore medical device registration support, healthcare technologies, manufacturer market access and professional services in Bangladesh.";

export function generateMetadata(): Metadata {
  const metadata = createPublicMetadata({
    title: "Healthcare Technology & Market Access",
    description: HOME_DESCRIPTION,
    path: "/",
    type: "website",
  });

  return {
    ...metadata,

    title: {
      absolute: HOME_TITLE,
    },

    openGraph: {
      ...metadata.openGraph,
      title: HOME_TITLE,
    },

    twitter: {
      ...metadata.twitter,
      title: HOME_TITLE,
    },
  };
}

function OrganizationSchema() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${absoluteUrl("/")}#organization`,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    logo: absoluteUrl("/images/brand/logo.svg"),
    description: HOME_DESCRIPTION,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(schema).replace(
          /</g,
          "\\u003c",
        ),
      }}
    />
  );
}

export default function HomePage() {
  /*
  // Enable async HomePage before restoring this block.

  const [services, technologies] = await Promise.all([
    getHomepageSection("services"),
    getHomepageSection("technologies"),
  ]);
  */

  return (
    <>
      <OrganizationSchema />

      <Hero />

      <Registration />

      {/* Temporarily disabled homepage sections */}

      {/* <HomeServices data={services} /> */}

      {/* <Technologies data={technologies} /> */}

      <Manufacturers />

      <MarketAccess />

      <ServicePackages />

      <TradersEpc />

      <WhyOpenmed />

      <OtherServices />

      <Insights />

      <Faq />

      <Contact />

      <WhatsApp />

      <PromotionPopup />
    </>
  );
}
