
"use client";

import Link from "next/link";

import {
  useEffect,
  useRef,
} from "react";

import type { CSSProperties } from "react";

import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Globe2,
  GraduationCap,
  HeartPulse,
  Wrench,
  BriefcaseBusiness,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

import type {
  HomepageSectionData,
} from "@/lib/public/homepage";

import {
  publicNavigation as routes,
} from "@/lib/public/navigation";

import styles from "./home-services.module.scss";

const serviceIcons: Record<string, LucideIcon> = {
  medical_device_registration: ClipboardCheck,
  manufacturer_market_access: Globe2,
  bangladesh_desk: Globe2,
  regulatory: ShieldCheck,
  tender_project: BriefcaseBusiness,
  traders_epc: Building2,
  technical_after_sales: Wrench,
  healthcare_ai: HeartPulse,
  academy: GraduationCap,
};

type Service = {
  id: string;
  title: string;
  description: string;
  category: string;
  href: string;
  icon: LucideIcon;
};

type HomeServicesProps = {
  data?: HomepageSectionData;
};

const unavailableData: HomepageSectionData = {
  status: "unavailable",
  items: [],
  total: null,
};

function SectionGraphics() {
  return (
    <div
      className={styles.graphics}
      aria-hidden="true"
    >
      <svg
        className={styles.bottomWave}
        viewBox="0 0 600 160"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <linearGradient
            id="expertise-wave"
            x1="0"
            y1="0"
            x2="600"
            y2="160"
            gradientUnits="userSpaceOnUse"
          >
            <stop
              stopColor="#18B185"
              stopOpacity=".12"
            />

            <stop
              offset=".6"
              stopColor="#18B185"
              stopOpacity=".85"
            />

            <stop
              offset="1"
              stopColor="#18B185"
              stopOpacity="0"
            />
          </linearGradient>
        </defs>

        <path
          d="M0 10C200 30 220 155 600 160H0V10Z"
          fill="#A82661"
          opacity=".85"
        />

        <path
          d="M0 0C170 5 220 160 490 160H0V0Z"
          fill="url(#expertise-wave)"
        />

        <path
          d="M0 0C100 20 150 65 220 105C130 60 70 50 0 60V0Z"
          fill="#FFFFFF"
          opacity=".45"
        />
      </svg>

      <svg
        className={styles.topWave}
        viewBox="0 0 320 150"
        fill="none"
      >
        <path
          d="M0 0H320V150C240 60 140 15 0 0Z"
          fill="#18B185"
          opacity=".09"
        />

        <path
          d="M140 0H320V85C260 40 210 15 140 0Z"
          fill="#A82661"
          opacity=".06"
        />
      </svg>
    </div>
  );
}

type ServiceCardProps = {
  service: Service;
  index: number;
  featured?: boolean;
};

function ServiceCard({
  service,
  index,
  featured = false,
}: ServiceCardProps) {
  const Icon = service.icon;

  return (
    <article
      className={
        featured
          ? styles.featuredWrapper
          : styles.cardWrapper
      }
      data-service-motion="card"
      style={
        {
          "--card-index": index,
        } as CSSProperties
      }
    >
      <div
        className={[
          styles.card,
          featured ? styles.featuredCard : "",
          service.category === "healthcare_ai"
            ? styles.magentaCard
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {featured && (
          <svg
            className={styles.featuredGraphic}
            viewBox="0 0 250 200"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M0 0H250V200C240 85 110 10 0 0Z"
              fill="#18B185"
              opacity=".15"
            />

            <path
              d="M60 0H250V140C200 65 140 15 60 0Z"
              fill="#18B185"
              opacity=".35"
            />

            <path
              d="M120 0H250V75C210 35 170 10 120 0Z"
              fill="#18B185"
              opacity=".22"
            />
          </svg>
        )}

        <div className={styles.iconBox}>
          <Icon
            size={featured ? 43 : 29}
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </div>

        <div className={styles.cardContent}>
          <h3>{service.title}</h3>

          <p>{service.description}</p>

          <Link
            href={service.href}
            className={
              featured
                ? styles.featuredButton
                : styles.cardLink
            }
            aria-label={`Explore ${service.title}`}
          >
            {featured
              ? service.category ===
                "medical_device_registration"
                ? "Explore Registration"
                : "Explore Service"
              : "Learn More"}

            <ArrowRight
              size={16}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function HomeServices({
  data = unavailableData,
}: HomeServicesProps) {
  const sectionRef = useRef<HTMLElement>(null);

  const services: Service[] = data.items.map(
    (item) => {
      const category =
        "category" in item.details
          ? item.details.category
          : "";

      return {
        id: item.slug,

        title: item.title,

        description: item.summary,

        category,

        href: item.href,

        icon:
          serviceIcons[category] ??
          BriefcaseBusiness,
      };
    },
  );

  const featuredService = services[0];

  const supportingServices = services.slice(1);

  const motionKey = services
    .map((service) => service.id)
    .join("|");

  useEffect(() => {
    const element = sectionRef.current;

    if (
      !element ||
      !("IntersectionObserver" in window)
    ) {
      return;
    }

    const section: HTMLElement = element;

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-service-motion]",
      ),
    );

    let observer: IntersectionObserver | undefined;

    function configureObserver() {
      observer?.disconnect();

      targets.forEach((target) => {
        delete target.dataset.serviceState;
      });

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target =
              entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.serviceState =
                "active";
            } else {
              delete target.dataset.serviceState;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px",
        },
      );

      targets.forEach((target) => {
        observer?.observe(target);
      });
    }

    configureObserver();

    preference.addEventListener(
      "change",
      configureObserver,
    );

    return () => {
      observer?.disconnect();

      preference.removeEventListener(
        "change",
        configureObserver,
      );

      targets.forEach((target) => {
        delete target.dataset.serviceState;
      });
    };
  }, [motionKey, data.status]);

  return (
    <section
      ref={sectionRef}
      id="services"
      className={styles.section}
      aria-labelledby="services-heading"
    >
      <SectionGraphics />

      <div className={styles.container}>
        <div className={styles.layout}>
          <header
            className={styles.intro}
            data-service-motion="heading"
          >
            <div className={styles.eyebrow}>
              <span aria-hidden="true" />

              Our Expertise
            </div>

            <h2 id="services-heading">
              Healthcare

              <br className={styles.desktopBreak} />

              {" "}Solutions &

              <br className={styles.desktopBreak} />

              {" "}

              <span>Services</span>
            </h2>

            <p>
              Professional support across healthcare
              technology, market development and
              industry operations.
            </p>
          </header>

          {data.status === "ready" &&
          featuredService ? (
            <>
              <ServiceCard
                service={featuredService}
                index={0}
                featured
              />

              {supportingServices.length > 0 && (
                <div
                  className={styles.supportingGrid}
                >
                  {supportingServices.map(
                    (service, index) => (
                      <ServiceCard
                        key={service.id}
                        service={service}
                        index={index + 1}
                      />
                    ),
                  )}
                </div>
              )}

              {data.total > services.length && (
                <div>
                  <Link
                    href={routes.services}
                    className={styles.cardLink}
                  >
                    View All Services

                    <ArrowRight
                      size={16}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className={styles.featuredWrapper}>
              <div
                className={styles.card}
                role="status"
              >
                <div className={styles.cardContent}>
                  <h3>
                    {data.status === "empty"
                      ? "Services Coming Soon"
                      : "Services Temporarily Unavailable"}
                  </h3>

                  <p>
                    {data.status === "empty"
                      ? "Our published services will appear here when available."
                      : "Please check back later or contact our team for assistance."}
                  </p>

                  <Link
                    href={routes.contact}
                    className={styles.cardLink}
                  >
                    Contact Our Team

                    <ArrowRight
                      size={16}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
