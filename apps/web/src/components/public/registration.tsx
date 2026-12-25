"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  FileCheck2,
  FileText,
  ShieldCheck,
  Workflow,
} from "lucide-react";

import styles from "./registration.module.scss";

const features = [
  {
    id: "regulatory",
    title: "Regulatory Guidance",
    description: "Understand applicable requirements",
    icon: ShieldCheck,
  },
  {
    id: "documentation",
    title: "Documentation Support",
    description: "Prepare and organize required documents",
    icon: FileText,
  },
  {
    id: "application",
    title: "Application Coordination",
    description: "Coordinate application preparation",
    icon: Workflow,
  },
  {
    id: "follow-up",
    title: "Registration Follow-up",
    description: "Track progress and coordinate next steps",
    icon: FileCheck2,
  },
] as const;

const description =
  "Navigate Bangladesh's medical device regulatory requirements with professional documentation, application coordination and local regulatory support.";

function motionIndex(index: number): CSSProperties {
  return {
    "--motion-index": index,
  } as CSSProperties;
}

function AnimatedWords({ text }: { text: string }) {
  return (
    <span aria-hidden="true">
      {text.split(" ").map((word, index) => (
        <span key={`${word}-${index}`}>
          <span
            className={styles.motionWord}
            style={motionIndex(index)}
          >
            {word}
          </span>{" "}
        </span>
      ))}
    </span>
  );
}

export function Registration() {
  const sectionRef = useRef<HTMLElement>(null);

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
        "[data-registration-motion]",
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

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (
              entry.isIntersecting &&
              entry.intersectionRatio >= 0.15
            ) {
              target.dataset.motionState = "active";
            } else if (!entry.isIntersecting) {
              target.dataset.motionState = "waiting";
            }
          });
        },
        {
          threshold: [0, 0.15],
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
      id="medical-device-registration"
      className={styles.section}
      aria-labelledby="registration-heading"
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
        className={styles.topPattern}
        aria-hidden="true"
      />

      <div
        className={styles.bottomPattern}
        aria-hidden="true"
      />

      <div
        className={styles.ambientGlow}
        aria-hidden="true"
      />

      <div className={styles.container}>
        <div className={styles.grid}>
          {/* Independently animated medical artwork */}

          <div
            className={styles.visual}
            data-registration-motion="image"
          >
            <div className={styles.imageMotion}>
              <div className={styles.imageFrame}>
                <Image
                  src="/images/services/medical-registration.png"
                  alt="Medical equipment and a medical device registration checklist"
                  fill
                  sizes="(max-width: 1023px) 100vw, 46vw"
                  quality={85}
                  className={styles.image}
                />

                <div
                  className={styles.imageShine}
                  aria-hidden="true"
                />

                <div
                  className={styles.imageOverlay}
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          {/* Registration content */}

          <div className={styles.content}>
            <div
              className={styles.intro}
              data-registration-motion="heading"
            >
              <div className={styles.eyebrow}>
                <span
                  className={styles.statusDot}
                  aria-hidden="true"
                />

                Regulatory & Compliance
              </div>

              <h2
                id="registration-heading"
                className={styles.heading}
                aria-label="Medical Device Registration in Bangladesh."
              >
                <span className={styles.headingLine}>
                  <span className={styles.headingText}>
                    <AnimatedWords
                      text="Medical Device Registration in"
                    />
                  </span>
                </span>{" "}

                <span
                  className={`${styles.headingLine} ${styles.highlight}`}
                  aria-hidden="true"
                >
                  <span className={styles.headingText}>
                    {Array.from("Bangladesh.").map(
                      (letter, index) => (
                        <span
                          key={`${letter}-${index}`}
                          className={styles.motionLetter}
                          style={motionIndex(index)}
                        >
                          {letter}
                        </span>
                      ),
                    )}
                  </span>
                </span>
              </h2>
            </div>

            <p
              className={styles.description}
              data-registration-motion="description"
            >
              <span className={styles.srOnly}>
                {description}
              </span>

              <AnimatedWords text={description} />
            </p>

            {/* Individually animated feature cards */}

            <ul className={styles.features}>
              {features.map((feature, index) => {
                const Icon = feature.icon;

                return (
                  <li
                    key={feature.id}
                    className={styles.feature}
                    data-registration-motion="feature"
                    style={motionIndex(index)}
                  >
                    <div className={styles.featureIcon}>
                      <Icon
                        size={27}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    </div>

                    <div className={styles.featureContent}>
                      <h3>{feature.title}</h3>

                      <p>{feature.description}</p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Independently animated actions */}

            <div
              className={styles.actions}
              data-registration-motion="actions"
            >
              <Link
                href="/medical-device-registration"
                className={styles.button}
              >
                <span>Explore Registration</span>

                <ArrowUpRight
                  size={19}
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="/#contact"
                className={styles.textLink}
              >
                <span>Discuss Requirements</span>

                <ArrowUpRight
                  size={18}
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}