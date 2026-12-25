"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Minus,
  Sprout,
  TrendingUp,
  Globe2,
} from "lucide-react";

import styles from "./service-packages.module.scss";

const modules = [
  { key: "A", title: "Product Introduction" },
  { key: "B", title: "Find the Right Dealer" },
  { key: "C", title: "Trial & Pricing" },
  { key: "D", title: "Exhibition & Launch" },
] as const;

type ModuleKey = (typeof modules)[number]["key"];

type ServicePackage = {
  id: string;
  title: string;
  description: string;
  icon: typeof Sprout;
  modules: readonly ModuleKey[];
  featured: boolean;
  label?: string;
};

const packages: readonly ServicePackage[] = [
  {
    id: "starter",
    title: "Starter",
    description: "Explore the market.",
    icon: Sprout,
    modules: ["A", "B"],
    featured: false,
  },
  {
    id: "growth",
    title: "Growth",
    description: "Expand your opportunities.",
    icon: TrendingUp,
    modules: ["A", "B", "C"],
    featured: true,
    label: "Growth Plan",
  },
  {
    id: "complete",
    title: "Complete",
    description: "Comprehensive market entry support.",
    icon: Globe2,
    modules: ["A", "B", "C", "D"],
    featured: false,
  },
];

function motionIndex(index: number): CSSProperties {
  return {
    "--motion-index": index,
  } as CSSProperties;
}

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
        <span key={wordIndex}>
          {wordIndex > 0 ? " " : ""}

          <span className={styles.word}>
            {Array.from(word).map((letter, index) => (
              <span
                key={index}
                className={styles.letter}
                style={motionIndex(characterIndex++)}
              >
                {letter}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

function CardWaves() {
  return (
    <svg
      className={styles.cardWaves}
      viewBox="0 0 400 80"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M0 28 C100 70 200 0 400 35 L400 80 L0 80 Z"
        fill="#18B185"
        opacity=".20"
      />

      <path
        d="M0 55 C130 20 230 80 400 12 L400 80 L0 80 Z"
        fill="#18B185"
        opacity=".15"
      />

      <path
        d="M170 80 C260 68 320 12 400 8 L400 80 Z"
        fill="#A82661"
        opacity=".90"
      />
    </svg>
  );
}

export function ServicePackages() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;

    if (!section) {
      return;
    }

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-package-motion]",
      ),
    );

    let observer: IntersectionObserver | null = null;

    function resetMotion() {
      observer?.disconnect();
      observer = null;

      targets.forEach((target) => {
        delete target.dataset.motionState;
      });
    }

    function configureMotion() {
      resetMotion();

      if (
        preference.matches ||
        !("IntersectionObserver" in window)
      ) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.motionState = "active";
            } else {
              delete target.dataset.motionState;
            }
          });
        },
        {
          threshold: 0,
          rootMargin: "0px 0px -30px 0px",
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
  }, []);

  return (
    <section
      ref={sectionRef}
      id="service-packages"
      className={styles.section}
      aria-labelledby="service-packages-heading"
    >
      {/* Decorative section background */}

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
        {/* Section heading */}

        <header
          className={styles.header}
          data-package-motion="heading"
        >
          <div className={styles.eyebrow}>
            <span aria-hidden="true" />

            Flexible Service Packages

            <span aria-hidden="true" />
          </div>

          <h2
            id="service-packages-heading"
            className={styles.heading}
            aria-label="Choose Your Market Entry Plan."
          >
            <AnimatedText text="Choose Your" />

            {" "}

            <span className={styles.highlight}>
              <AnimatedText
                text="Market Entry Plan."
                offset={11}
              />
            </span>
          </h2>

          <p className={styles.description}>
            Flexible support for different business
            requirements.
          </p>
        </header>

        {/* Service package cards */}

        <div className={styles.grid}>
          {packages.map((item, index) => {
            const Icon = item.icon;

            return (
              <article
                key={item.id}
                id={`package-${item.id}`}
                aria-labelledby={`package-${item.id}-heading`}
                className={`${styles.cardSlot} ${
                  item.featured ? styles.featured : ""
                }`}
                data-package-motion="card"
                style={motionIndex(index)}
              >
                <div className={styles.card}>
                  {item.label && (
                    <div className={styles.featuredLabel}>
                      <TrendingUp
                        size={17}
                        aria-hidden="true"
                      />

                      {item.label}
                    </div>
                  )}

                  {/* Package header */}

                  <div className={styles.cardHeader}>
                    <div className={styles.iconBox}>
                      <Icon
                        size={43}
                        strokeWidth={1.65}
                        aria-hidden="true"
                      />
                    </div>

                    <div className={styles.cardCopy}>
                      <h3
                        id={`package-${item.id}-heading`}
                        className={styles.cardTitle}
                      >
                        {item.title}
                      </h3>

                      <p className={styles.cardDescription}>
                        {item.description}
                      </p>
                    </div>

                    <svg
                      className={styles.headerWave}
                      viewBox="0 0 400 60"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path
                        d="M0 20 C160 80 240 45 400 0 L400 60 L0 60 Z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>

                  {/* Package modules */}

                  <div className={styles.cardBody}>
                    <div className={styles.moduleHeading}>
                      <h4>Program modules</h4>

                      <span aria-hidden="true" />
                    </div>

                    <ul className={styles.moduleList}>
                      {modules.map((module, moduleIndex) => {
                        const included =
                          item.modules.includes(module.key);

                        return (
                          <li
                            key={module.key}
                            className={`${styles.moduleItem} ${
                              included
                                ? styles.included
                                : styles.excluded
                            }`}
                            style={motionIndex(moduleIndex)}
                          >
                            <span
                              className={styles.moduleStatus}
                              aria-hidden="true"
                            >
                              {included ? (
                                <Check
                                  size={14}
                                  strokeWidth={2.8}
                                />
                              ) : (
                                <Minus
                                  size={14}
                                  strokeWidth={2.5}
                                />
                              )}
                            </span>

                            <span>{module.title}</span>

                            <span className={styles.srOnly}>
                              {included
                                ? " — Included"
                                : " — Not included"}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    {/* Package call to action */}

                    <Link
                      href="/#contact"
                      className={styles.button}
                      aria-label={`Get started with the ${item.title} package`}
                    >
                      Get Started

                      <ArrowUpRight
                        size={20}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>

                  <CardWaves />
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}