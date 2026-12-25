
"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Layers,
  Settings,
  ShieldCheck,
  Headset,
} from "lucide-react";

import styles from "./why-openmed.module.scss";

const advantages = [
  {
    id: "end-to-end-support",
    title: "End-to-end support",
    description:
      "From registration and market access to project delivery and long-term service.",
    icon: Layers,
    accent: "green",
  },
  {
    id: "local-execution",
    title: "Local execution strength",
    description:
      "Local coordination, business representation and practical project support in Bangladesh.",
    icon: Settings,
    accent: "pink",
  },
  {
    id: "regulatory-compliance",
    title: "Regulatory & compliance focus",
    description:
      "Guidance across Bangladesh's healthcare regulations, documentation and device registration.",
    icon: ShieldCheck,
    accent: "pink",
  },
  {
    id: "practical-collaboration",
    title: "Responsive & practical collaboration",
    description:
      "Clear communication, coordinated support and solutions aligned to your project needs.",
    icon: Headset,
    accent: "green",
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

function BackgroundGraphics() {
  return (
    <div className={styles.graphics} aria-hidden="true">
      <svg
        className={styles.topCurve}
        viewBox="0 0 300 160"
        fill="none"
        focusable="false"
      >
        <path
          d="M20 -30 C90 80 190 140 320 95"
          stroke="currentColor"
          strokeWidth="1.2"
        />

        <path
          d="M42 -30 C110 70 205 115 320 78"
          stroke="currentColor"
          strokeWidth="1.2"
        />

        <path
          d="M64 -30 C130 60 220 95 320 61"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>

      <svg
        className={styles.bottomCurve}
        viewBox="0 0 320 160"
        fill="none"
        focusable="false"
      >
        <path
          d="M-30 65 C100 5 205 60 330 185"
          stroke="currentColor"
          strokeWidth="1.2"
        />

        <path
          d="M-30 85 C100 25 205 80 330 205"
          stroke="currentColor"
          strokeWidth="1.2"
        />

        <path
          d="M-30 105 C100 45 205 100 330 225"
          stroke="currentColor"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}

export function WhyOpenmed() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = sectionRef.current;

    if (!element || !("IntersectionObserver" in window)) {
      return;
    }

    // Preserve the non-null type inside nested callbacks.
    const section: HTMLElement = element;

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-why-motion]",
      ),
    );

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    let observer: IntersectionObserver | undefined;

    function resetMotion() {
      targets.forEach((target) => {
        delete target.dataset.whyState;
      });
    }

    function configureMotion() {
      observer?.disconnect();

      resetMotion();

      if (preference.matches) {
        return;
      }

      // Observe stable wrappers instead of animated elements.
      // Reset the animation whenever a wrapper leaves the viewport.
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.whyState = "active";
            } else {
              delete target.dataset.whyState;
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

    configureMotion();

    preference.addEventListener(
      "change",
      configureMotion,
    );

    return () => {
      observer?.disconnect();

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
      id="about"
      className={styles.section}
      aria-labelledby="why-openmed-heading"
    >
      <BackgroundGraphics />

      <div className={styles.container}>
        <div className={styles.layout}>
          <header
            className={styles.introduction}
            data-why-motion="introduction"
          >
            <div className={styles.eyebrow}>
              <span>Why OpenMed Solutions</span>

              <span
                className={styles.eyebrowLine}
                aria-hidden="true"
              />
            </div>

            <h2
              id="why-openmed-heading"
              className={styles.heading}
              aria-label="The Right Partner for Healthcare Technology in Bangladesh"
            >
              <span className={styles.headingLine}>
                <AnimatedText text="The Right Partner for" />
              </span>

              <span className={styles.headingLine}>
                <AnimatedText
                  text="Healthcare Technology"
                  offset={18}
                />
              </span>

              <span className={styles.highlight}>
                <AnimatedText
                  text="in Bangladesh"
                  offset={38}
                />
              </span>
            </h2>

            <p className={styles.description}>
              A focused, end-to-end partner that combines
              regulatory know-how, technical expertise and
              on-the-ground coordination to support your
              healthcare projects in Bangladesh.
            </p>

            <div className={styles.actions}>
              <Link
                href="/#services"
                className={styles.primaryButton}
              >
                <span>Explore Our Expertise</span>

                <ArrowRight
                  size={21}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </Link>
            </div>
          </header>

          <div
            className={styles.divider}
            data-why-motion="divider"
            aria-hidden="true"
          >
            <span className={styles.dividerGreen} />
            <span className={styles.dividerPink} />
          </div>

          <ul className={styles.cardGrid}>
            {advantages.map((advantage, index) => {
              const Icon = advantage.icon;

              return (
                <li
                  key={advantage.id}
                  id={`why-${advantage.id}`}
                  className={[
                    styles.card,
                    advantage.accent === "green"
                      ? styles.greenCard
                      : styles.pinkCard,
                  ].join(" ")}
                  data-why-motion="card"
                  style={
                    {
                      "--card-index": index,
                    } as CSSProperties
                  }
                >
                  <div className={styles.cardSurface}>
                    <span
                      className={styles.cardBorder}
                      aria-hidden="true"
                    />

                    <div
                      className={styles.iconBox}
                      aria-hidden="true"
                    >
                      <Icon size={34} strokeWidth={1.8} />
                    </div>

                    <div className={styles.cardContent}>
                      <h3 className={styles.cardTitle}>
                        {advantage.title}
                      </h3>

                      <p className={styles.cardDescription}>
                        {advantage.description}
                      </p>
                    </div>

                    <ArrowRight
                      className={styles.cardArrow}
                      size={23}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
