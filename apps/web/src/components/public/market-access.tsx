"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  PackageSearch,
  Handshake,
  ChartNoAxesCombined,
  Rocket,
} from "lucide-react";

import styles from "./market-access.module.scss";

const program = {
  eyebrow: "Bangladesh Market Access Program",
  heading: "Your Roadmap to",
  highlight: "Market Entry.",
  description:
    "A structured four-module program designed to support global healthcare technology manufacturers exploring the Bangladesh market.",
  modules: [
    {
      id: "product-introduction",
      key: "A",
      title: "Product Introduction",
      description:
        "Understand your product potential, market requirements and positioning within the Bangladesh healthcare sector.",
      image: "/images/market-access/product-introduction.png",
      alt: "Healthcare technology market research and product assessment",
      icon: PackageSearch,
      features: [
        "Product and portfolio assessment",
        "Local market research",
        "Competitor and market analysis",
        "Product positioning strategy",
      ],
    },
    {
      id: "dealer-partnership",
      key: "B",
      title: "Find the Right Dealer",
      description:
        "Identify suitable local distributors and explore business partnerships aligned with your product portfolio and market objectives.",
      image: "/images/market-access/dealer-partnership.png",
      alt: "Medical technology distribution partnership discussion",
      icon: Handshake,
      features: [
        "Potential dealer identification",
        "Distributor capability assessment",
        "Business matching and introductions",
        "Partnership coordination",
      ],
    },
    {
      id: "trial-pricing",
      key: "C",
      title: "Trial & Pricing",
      description:
        "Coordinate product demonstrations, gather relevant market feedback and develop a suitable local pricing strategy.",
      image: "/images/market-access/trial-pricing.png",
      alt: "Medical equipment specialist demonstrating an ultrasound system",
      icon: ChartNoAxesCombined,
      features: [
        "Product demonstration coordination",
        "Product trial planning",
        "Market feedback collection",
        "Competitive pricing assessment",
      ],
    },
    {
      id: "exhibition-launch",
      key: "D",
      title: "Exhibition & Launch",
      description:
        "Support product awareness, exhibition participation and coordinated market launch activities in Bangladesh.",
      image: "/images/market-access/exhibition-launch.png",
      alt: "International healthcare technology exhibition",
      icon: Rocket,
      features: [
        "Exhibition participation planning",
        "Product promotion coordination",
        "Business networking support",
        "Market launch planning",
      ],
    },
  ],
} as const;

function motionIndex(index: number): CSSProperties {
  return {
    "--motion-index": index,
  } as CSSProperties;
}

function AnimatedHeading({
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

          <span className={styles.animatedWord}>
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

export function MarketAccess() {
  const sectionRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const timeline = timelineRef.current;

    if (!section || !timeline) {
      return;
    }

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-market-motion]",
      ),
    );

    let observer: IntersectionObserver | null = null;
    let frame = 0;

    function updateProgress() {
      frame = 0;

      if (!timeline || preference.matches) {
        return;
      }

      const rect = timeline.getBoundingClientRect();

      if (rect.height <= 0) {
        return;
      }

      const trigger = window.innerHeight * 0.65;

      const progress = Math.min(
        1,
        Math.max(
          0,
          (trigger - rect.top) / rect.height,
        ),
      );

      timeline.style.setProperty(
        "--timeline-progress",
        String(progress),
      );
    }

    function scheduleProgress() {
      if (frame === 0) {
        frame = window.requestAnimationFrame(
          updateProgress,
        );
      }
    }

    function resetMotion() {
      observer?.disconnect();
      observer = null;

      window.removeEventListener(
        "scroll",
        scheduleProgress,
      );

      window.removeEventListener(
        "resize",
        scheduleProgress,
      );

      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }

      targets.forEach((target) => {
        delete target.dataset.motionState;
      });

      timeline?.style.removeProperty(
        "--timeline-progress",
      );
    }

    function configureMotion() {
      resetMotion();

      if (preference.matches) {
        return;
      }

      if ("IntersectionObserver" in window) {
        observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              const target =
                entry.target as HTMLElement;

              if (entry.isIntersecting) {
                target.dataset.motionState =
                  "active";
              } else {
                delete target.dataset.motionState;
              }
            });
          },
          {
            threshold: 0,
            rootMargin: "0px 0px -40px 0px",
          },
        );

        targets.forEach((target) => {
          observer?.observe(target);
        });
      }

      window.addEventListener(
        "scroll",
        scheduleProgress,
        { passive: true },
      );

      window.addEventListener(
        "resize",
        scheduleProgress,
      );

      scheduleProgress();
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
      id="market-access"
      aria-labelledby="market-access-heading"
      className={styles.section}
    >
      {/* Decorative background */}

      <div
        className={styles.topWave}
        aria-hidden="true"
      />

      <div
        className={styles.bottomWave}
        aria-hidden="true"
      />

      <div
        className={styles.pattern}
        aria-hidden="true"
      />

      <div className={styles.container}>
        {/* Program introduction */}

        <header
          className={styles.header}
          data-market-motion="heading"
        >
          <div className={styles.eyebrow}>
            <span
              className={styles.statusDot}
              aria-hidden="true"
            />

            {program.eyebrow}
          </div>

          <h2
            id="market-access-heading"
            className={styles.heading}
            aria-label={`${program.heading} ${program.highlight}`}
          >
            <AnimatedHeading
              text={program.heading}
            />

            {" "}

            <span className={styles.highlight}>
              <AnimatedHeading
                text={program.highlight}
                offset={program.heading.length}
              />
            </span>
          </h2>

          <p className={styles.description}>
            {program.description}
          </p>
        </header>

        {/* Market access timeline */}

        <ol
          ref={timelineRef}
          className={styles.timeline}
          aria-label="Market access program modules"
        >
          {program.modules.map((module, index) => {
            const Icon = module.icon;

            const isReversed = index % 2 !== 0;

            return (
              <li
                key={module.id}
                id={`market-access-${module.id}`}
                className={`${styles.module} ${
                  isReversed ? styles.reversed : ""
                }`}
                data-market-motion="module"
              >
                {/* Module image */}

                <div className={styles.visual}>
                  <div className={styles.imageFrame}>
                    <Image
                      src={module.image}
                      alt={module.alt}
                      fill
                      quality={85}
                      sizes="(max-width: 767px) 90vw, (max-width: 1279px) 42vw, 620px"
                      className={styles.image}
                    />

                    <div
                      className={styles.imageOverlay}
                      aria-hidden="true"
                    />

                    <div
                      className={styles.imageShine}
                      aria-hidden="true"
                    />

                    <div
                      className={styles.imageLabel}
                      aria-hidden="true"
                    >
                      <Icon
                        size={18}
                        strokeWidth={1.8}
                      />

                      <span>Module {module.key}</span>
                    </div>
                  </div>
                </div>

                {/* Timeline marker */}

                <div
                  className={styles.marker}
                  aria-hidden="true"
                >
                  <span
                    className={styles.markerCircle}
                  >
                    {module.key}
                  </span>
                </div>

                {/* Module details */}

                <div className={styles.content}>
                  <div className={styles.moduleLabel}>
                    <span
                      className={styles.moduleIcon}
                    >
                      <Icon
                        size={23}
                        strokeWidth={1.7}
                        aria-hidden="true"
                      />
                    </span>

                    <span>Module {module.key}</span>
                  </div>

                  <h3 className={styles.moduleTitle}>
                    {module.title}
                  </h3>

                  <p
                    className={styles.moduleDescription}
                  >
                    {module.description}
                  </p>

                  <ul className={styles.features}>
                    {module.features.map(
                      (feature, featureIndex) => (
                        <li
                          key={feature}
                          className={styles.feature}
                          style={motionIndex(
                            featureIndex,
                          )}
                        >
                          <CheckCircle2
                            size={19}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />

                          <span>{feature}</span>
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Program call to action */}

        <div
          className={styles.actions}
          data-market-motion="actions"
        >
          <Link
            href="/#contact"
            className={styles.primaryButton}
          >
            Discuss Your Market Entry

            <ArrowUpRight
              size={20}
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/#manufacturers"
            className={styles.textLink}
          >
            Manufacturer Support

            <ArrowUpRight
              size={18}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}