import type { Metadata } from "next";

import { Hero } from "@/components/public/hero";
import { Registration } from "@/components/public/registration";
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

export const metadata: Metadata = {
  title: {
    absolute:
      "OpenMed Solutions | Healthcare Technology & Market Access",
  },
  description:
    "Explore medical device registration support, healthcare technologies, manufacturer market access and professional services in Bangladesh.",
};

export default function HomePage() {
  return (
    <>
      <Hero />

      <Registration />

      {/* <HomeServices /> */}

      {/* <Technologies /> */}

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