
"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

import Image from "next/image";
import Link from "next/link";

import {
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  HeartPulse,
  Microscope,
  ScanLine,
  Cpu,
  type LucideIcon,
} from "lucide-react";

import type {
  HomepageSectionData,
} from "@/lib/public/homepage";

import {
  publicNavigation as routes,
} from "@/lib/public/navigation";

import styles from "./technologies.module.scss";

type TechnologyVisual = {
  image?: string;
  alt: string;
  icon: LucideIcon;
  layout:
    | "imaging"
    | "laboratory"
    | "critical"
    | "intelligence";
};

const technologyVisuals: Record<
  string,
  TechnologyVisual
> = {
  "diagnostic-imaging": {
    image:
      "/images/technologies/diagnostic-imaging.png",

    alt: "Modern diagnostic imaging equipment",

    icon: ScanLine,

    layout: "imaging",
  },

  "laboratory-technology": {
    image:
      "/images/technologies/laboratory.png",

    alt: "Clinical laboratory diagnostic equipment",

    icon: Microscope,

    layout: "laboratory",
  },

  "critical-care": {
    image:
      "/images/technologies/critical-care.png",

    alt: "Intensive care and patient monitoring equipment",

    icon: HeartPulse,

    layout: "critical",
  },

  "healthcare-ai": {
    image:
      "/images/technologies/healthcare-ai.png",

    alt: "Healthcare professional using medical imaging software",

    icon: BrainCircuit,

    layout: "intelligence",
  },
};

const defaultVisual: TechnologyVisual = {
  alt: "",

  icon: Cpu,

  layout: "laboratory",
};

const unavailableData: HomepageSectionData = {
  status: "unavailable",
  items: [],
  total: null,
};

type TechnologiesProps = {
  data?: HomepageSectionData;
};

const description =
  "Focused expertise across key healthcare technologies to support your market access, registration and commercialization goals in Bangladesh.";

function motionIndex(
  index: number,
): CSSProperties {
  return {
    "--motion-index": index,
  } as CSSProperties;
}

function AnimatedLetters({
  text,
  offset = 0,
}: {
  text: string;
  offset?: number;
}) {
  return (
    <span
      className={styles.animatedWord}
      aria-hidden="true"
    >
      {Array.from(text).map(
        (letter, index) => (
          <span
            key={`${letter}-${index}`}
            className={styles.letter}
            style={motionIndex(offset + index)}
          >
            {letter}
          </span>
        ),
      )}
    </span>
  );
}

function AnimatedWords({
  text,
}: {
  text: string;
}) {
  return (
    <span aria-hidden="true">
      {text.split(" ").map(
        (word, index) => (
          <span key={`${word}-${index}`}>
            <span
              className={styles.word}
              style={motionIndex(index)}
            >
              {word}
            </span>{" "}
          </span>
        ),
      )}
    </span>
  );
}

export function Technologies({
  data = unavailableData,
}: TechnologiesProps) {
  const sectionRef = useRef<HTMLElement>(null);

  const technologies = data.items.map(
    (item) => {
      const visual =
        Object.prototype.hasOwnProperty.call(
          technologyVisuals,
          item.slug,
        )
          ? technologyVisuals[item.slug]
          : defaultVisual;

      const application =
        "application" in item.details
          ? item.details.application
          : "";

      return {
        id: item.slug,

        title: item.title,

        description: item.summary,

        application,

        href: item.href,

        ...visual,
      };
    },
  );

  const motionKey = technologies
    .map((technology) => technology.id)
    .join("|");

  useEffect(() => {
    const section = sectionRef.current;

    if (
      !section ||
      !("IntersectionObserver" in window)
    ) {
      return;
    }

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-scroll-motion]",
      ),
    );

    let observer: IntersectionObserver | null =
      null;

    function resetMotion() {
      observer?.disconnect();

      observer = null;

      targets.forEach((target) => {
        delete target.dataset.motionState;
      });
    }

    function configureMotion() {
      resetMotion();

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target =
              entry.target as HTMLElement;

            if (
              entry.isIntersecting &&
              entry.intersectionRatio >= 0.2
            ) {
              target.dataset.motionState =
                "active";

              return;
            }

            if (!entry.isIntersecting) {
              target.dataset.motionState =
                "waiting";
            }
          });
        },
        {
          threshold: [0, 0.2],
        },
      );

      targets.forEach((target) => {
        observer?.observe(target);
      });
    }

    configureMotion();

    preference.addEventListener(
      "change",
      configureMotion,
    );

    return () => {
      resetMotion();

      preference.removeEventListener(
        "change",
        configureMotion,
      );
    };
  }, [motionKey, data.status]);

  return (
    <section
      ref={sectionRef}
      id="technologies"
      aria-labelledby="technologies-heading"
      className={styles.section}
    >
      <div
        className={styles.topWave}
        aria-hidden="true"
      />

      <div
        className={styles.bottomWave}
        aria-hidden="true"
      />

      <div
        className={styles.topPattern}
        aria-hidden="true"
      />

      <div
        className={styles.bottomPattern}
        aria-hidden="true"
      />

      <div className={styles.container}>
        <header
          className={styles.header}
          data-scroll-motion="heading"
        >
          <div className={styles.eyebrow}>
            <span
              className={styles.statusDot}
              aria-hidden="true"
            />

            Our Technology Expertise
          </div>

          <h2
            id="technologies-heading"
            className={styles.heading}
            aria-label="Technology Specializations"
          >
            <span className={styles.headingText}>
              <AnimatedLetters text="Technology" />

              {" "}

              <span className={styles.highlight}>
                <AnimatedLetters
                  text="Specializations"
                  offset={10}
                />

                <span
                  className={styles.caret}
                  aria-hidden="true"
                />
              </span>
            </span>
          </h2>

          <p
            className={styles.description}
            aria-label={description}
          >
            <AnimatedWords text={description} />
          </p>
        </header>

        {data.status === "ready" &&
        technologies.length > 0 ? (
          <div className={styles.grid}>
            {technologies.map((technology) => {
              const Icon = technology.icon;

              return (
                <article
                  key={technology.id}
                  id={`technology-${technology.id}`}
                  data-scroll-motion="card"
                  className={`${styles.card} ${
                    styles[technology.layout]
                  }`}
                >
                  <div className={styles.visual}>
                    <div
                      className={styles.imageFrame}
                    >
                      {technology.image ? (
                        <Image
                          src={technology.image}
                          alt={technology.alt}
                          fill
                          quality={85}
                          sizes="(max-width: 599px) 100vw, (max-width: 1023px) 50vw, 30vw"
                          className={styles.image}
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          style={{
                            position: "absolute",
                            inset: 0,
                            display: "grid",
                            placeItems: "center",
                            backgroundColor:
                              "#E8F5F0",
                            color: "#18B185",
                          }}
                        >
                          <Icon
                            size={72}
                            strokeWidth={1.2}
                          />
                        </div>
                      )}

                      <div
                        className={
                          styles.imageOverlay
                        }
                        aria-hidden="true"
                      />

                      <div
                        className={styles.imageShine}
                        aria-hidden="true"
                      />

                      <svg
                        className={styles.imageWave}
                        viewBox="0 0 400 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M0 100 C180 100 330 88 400 0 L400 100 Z"
                          fill="#18B185"
                          fillOpacity="0.25"
                        />

                        <path
                          d="M65 100 C220 96 345 78 400 20 L400 100 Z"
                          fill="#FFFFFF"
                          fillOpacity="0.85"
                        />

                        <path
                          d="M120 100 C260 94 355 72 400 36 L400 100 Z"
                          fill="#18B185"
                        />
                      </svg>
                    </div>
                  </div>

                  <div
                    className={styles.cardContent}
                  >
                    <div
                      className={styles.cardHeading}
                    >
                      <div
                        className={styles.iconBox}
                      >
                        <Icon
                          size={30}
                          strokeWidth={1.7}
                          aria-hidden="true"
                        />
                      </div>

                      <div
                        className={styles.cardCopy}
                      >
                        <h3
                          className={styles.cardTitle}
                        >
                          {technology.title}
                        </h3>

                        <p
                          className={
                            styles.cardDescription
                          }
                        >
                          {technology.description}
                        </p>
                      </div>
                    </div>

                    <div
                      className={styles.cardFooter}
                    >
                      {technology.application && (
                        <p
                          className={
                            styles.cardDescription
                          }
                        >
                          {technology.application}
                        </p>
                      )}

                      <Link
                        href={technology.href}
                        className={styles.cardButton}
                        aria-label={`Explore ${technology.title}`}
                      >
                        <ArrowRight
                          size={20}
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div
            className={styles.header}
            role="status"
          >
            <h3 className={styles.cardTitle}>
              {data.status === "empty"
                ? "Technologies Coming Soon"
                : "Technologies Temporarily Unavailable"}
            </h3>

            <p className={styles.description}>
              {data.status === "empty"
                ? "Published technology specializations will appear here when available."
                : "Please check back later or contact our team for assistance."}
            </p>
          </div>
        )}

        <div
          className={styles.actions}
          data-scroll-motion="actions"
        >
          <Link
            href={routes.technologies}
            className={styles.primaryButton}
          >
            <span>Explore All Technologies</span>

            <ArrowUpRight
              size={19}
              aria-hidden="true"
            />
          </Link>

          <Link
            href={routes.contact}
            className={styles.textLink}
          >
            <span>Talk to Our Expert</span>

            <ArrowUpRight
              size={19}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
