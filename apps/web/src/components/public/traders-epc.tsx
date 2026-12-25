
"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  FileCheck,
  ShieldCheck,
  Truck,
  HardHat,
  Settings,
  ClipboardCheck,
  Wrench,
} from "lucide-react";

import styles from "./traders-epc.module.scss";

const services = [
  {
    id: "tender-representation",
    title: "Tender representation",
    description: "Government, UN and donor projects",
    icon: FileCheck,
  },
  {
    id: "local-compliance",
    title: "Local compliance coordination",
    description: "Registration, licensing and safety approvals",
    icon: ShieldCheck,
  },
  {
    id: "import-logistics",
    title: "Import, clearing & logistics",
    description: "From port to project site",
    icon: Truck,
  },
  {
    id: "site-survey",
    title: "Site survey & subcontractors",
    description: "Vetted local partners",
    icon: HardHat,
  },
  {
    id: "installation",
    title: "Installation & commissioning",
    description: "Engineers on site, user training",
    icon: Settings,
  },
  {
    id: "third-party-inspection",
    title: "Third-party inspection",
    description: "Delivery and acceptance reports",
    icon: ClipboardCheck,
  },
  {
    id: "maintenance",
    title: "AMC & CMC after handover",
    description: "Long-term maintenance contracts",
    icon: Wrench,
  },
] as const;

function AnimatedText({
  text,
  offset = 0,
}: {
  text: string;
  offset?: number;
}) {
  let characterIndex = offset;

  return (
    <span aria-hidden="true">
      {text.split(" ").map((word, wordIndex) => (
        <span key={`${word}-${wordIndex}`}>
          {wordIndex > 0 && " "}

          <span className={styles.word}>
            {Array.from(word).map((character, index) => (
              <span
                key={index}
                className={styles.letter}
                style={
                  {
                    "--letter-index": characterIndex++,
                  } as CSSProperties
                }
              >
                {character}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

function SectionGraphics() {
  return (
    <div className={styles.graphics} aria-hidden="true">
      <svg
        className={styles.topWaves}
        viewBox="0 0 480 240"
        fill="none"
      >
        {Array.from({ length: 9 }, (_, index) => (
          <path
            key={index}
            d={`M${index * 22 - 80} -40 Q160 ${
              260 - index * 19
            } 520 ${index * 15 - 60}`}
            stroke="currentColor"
            strokeWidth="1"
          />
        ))}
      </svg>

      <svg
        className={styles.bottomWaves}
        viewBox="0 0 600 220"
        fill="none"
      >
        {Array.from({ length: 8 }, (_, index) => (
          <path
            key={index}
            d={`M-40 ${160 + index * 13} C150 ${
              -30 + index * 15
            } 350 ${-20 + index * 15} 640 ${
              180 + index * 13
            }`}
            stroke="currentColor"
            strokeWidth="1"
          />
        ))}
      </svg>

      <svg
        className={styles.rightWaves}
        viewBox="0 0 380 180"
        fill="none"
      >
        {Array.from({ length: 7 }, (_, index) => (
          <path
            key={index}
            d={`M-20 ${180 + index * 12} Q190 ${
              -70 + index * 18
            } 400 ${170 + index * 12}`}
            stroke="currentColor"
            strokeWidth="1"
          />
        ))}
      </svg>

      <div className={styles.topGreenRibbon} />
      <div className={styles.topPinkRibbon} />
      <div className={styles.bottomGreenRibbon} />
      <div className={styles.bottomPinkRibbon} />
    </div>
  );
}

export function TradersEpc() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = sectionRef.current;

    if (!element || !("IntersectionObserver" in window)) {
      return;
    }

    // Preserve the narrowed non-null type for nested callbacks.
    const section: HTMLElement = element;

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-epc-motion]",
      ),
    );

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    let contentObserver: IntersectionObserver | undefined;
    let sectionObserver: IntersectionObserver | undefined;

    function resetMotion() {
      targets.forEach((target) => {
        delete target.dataset.epcState;
      });

      delete section.dataset.epcVisible;
    }

    function configureMotion() {
      contentObserver?.disconnect();
      sectionObserver?.disconnect();

      resetMotion();

      if (preference.matches) {
        return;
      }

      // Replay content animations on viewport re-entry.
      contentObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.epcState = "active";
            } else {
              delete target.dataset.epcState;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px",
        },
      );

      // Replay decorative animations on section re-entry.
      sectionObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              section.dataset.epcVisible = "true";
            } else {
              delete section.dataset.epcVisible;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px",
        },
      );

      targets.forEach((target) => {
        contentObserver?.observe(target);
      });

      sectionObserver.observe(section);
    }

    configureMotion();

    preference.addEventListener(
      "change",
      configureMotion,
    );

    return () => {
      contentObserver?.disconnect();
      sectionObserver?.disconnect();

      preference.removeEventListener(
        "change",
        configureMotion,
      );

      resetMotion();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="traders-epc"
      className={styles.section}
      aria-labelledby="traders-epc-heading"
    >
      <SectionGraphics />

      <div className={styles.container}>
        <header
          className={styles.header}
          data-epc-motion="header"
        >
          <div className={styles.headingGroup}>
            <div className={styles.eyebrow}>
              <span>Traders & EPC Support</span>

              <span
                className={styles.eyebrowLine}
                aria-hidden="true"
              />
            </div>

            <h2
              id="traders-epc-heading"
              className={styles.heading}
              aria-label="Your local team for turnkey hospital and laboratory projects"
            >
              <span className={styles.headingLine}>
                <AnimatedText text="Your local team for turnkey" />
              </span>

              <span className={styles.highlight}>
                <AnimatedText
                  text="hospital and laboratory projects"
                  offset={26}
                />
              </span>
            </h2>
          </div>

          <div className={styles.introduction}>
            <p>
              You bring the project. We handle what needs people
              on the ground in Bangladesh, from bid to handover.
            </p>
          </div>
        </header>

        <ul className={styles.serviceGrid}>
          {services.map((service, index) => {
            const Icon = service.icon;
            const isWide = index >= 4;

            return (
              <li
                key={service.id}
                id={`epc-${service.id}`}
                className={[
                  styles.card,
                  index % 2 === 0
                    ? styles.greenCard
                    : styles.pinkCard,
                  isWide ? styles.wideCard : "",
                ].join(" ")}
                data-epc-motion="card"
                style={
                  {
                    "--card-index": index,
                  } as CSSProperties
                }
              >
                <div className={styles.cardSurface}>
                  <div
                    className={styles.cardBorder}
                    aria-hidden="true"
                  />

                  <div
                    className={styles.cornerGraphic}
                    aria-hidden="true"
                  />

                  <span
                    className={styles.cardNumber}
                    aria-hidden="true"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <div
                    className={styles.iconBox}
                    aria-hidden="true"
                  >
                    <Icon size={32} strokeWidth={1.8} />
                  </div>

                  <div className={styles.cardContent}>
                    <h3 className={styles.cardTitle}>
                      {service.title}
                    </h3>

                    <p className={styles.cardDescription}>
                      {service.description}
                    </p>
                  </div>

                  <ArrowUpRight
                    className={styles.cardArrow}
                    size={20}
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </div>
              </li>
            );
          })}
        </ul>

        <div
          className={styles.actions}
          data-epc-motion="actions"
        >
          <Link
            href="/#contact"
            className={styles.primaryButton}
          >
            <span>Book a project partner call</span>

            <ArrowUpRight
              size={19}
              strokeWidth={2}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
