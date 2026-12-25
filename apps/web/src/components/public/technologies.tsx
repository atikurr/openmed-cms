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
} from "lucide-react";

import styles from "./technologies.module.scss";

const technologies = [
  {
    id: "diagnostic-imaging",
    title: "Diagnostic Imaging",
    description: "MRI, CT, Ultrasound & X-Ray solutions",
    image: "/images/technologies/diagnostic-imaging.png",
    alt: "Modern diagnostic imaging equipment",
    icon: ScanLine,
    tags: ["MRI", "CT", "Ultrasound", "X-Ray"],
    layout: "imaging",
  },
  {
    id: "laboratory-technology",
    title: "Laboratory Technology",
    description: "Clinical diagnostics & laboratory systems",
    image: "/images/technologies/laboratory.png",
    alt: "Clinical laboratory diagnostic equipment",
    icon: Microscope,
    tags: ["Immunology", "Hematology", "Biochemistry"],
    layout: "laboratory",
  },
  {
    id: "critical-care",
    title: "Critical Care",
    description: "ICU, life-support & patient monitoring",
    image: "/images/technologies/critical-care.png",
    alt: "Intensive care and patient monitoring equipment",
    icon: HeartPulse,
    tags: ["ICU", "Ventilation", "Monitoring"],
    layout: "critical",
  },
  {
    id: "healthcare-ai",
    title: "Healthcare AI",
    description:
      "Digital health, medical imaging AI & intelligent solutions",
    image: "/images/technologies/healthcare-ai.png",
    alt: "Healthcare professional using medical imaging software",
    icon: BrainCircuit,
    tags: ["AI Imaging", "Clinical AI", "Data Analytics"],
    layout: "intelligence",
  },
] as const;

const description =
  "Focused expertise across key healthcare technologies to support your market access, registration and commercialization goals in Bangladesh.";

function motionIndex(index: number): CSSProperties {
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
      {Array.from(text).map((letter, index) => (
        <span
          key={`${letter}-${index}`}
          className={styles.letter}
          style={motionIndex(offset + index)}
        >
          {letter}
        </span>
      ))}
    </span>
  );
}

function AnimatedWords({ text }: { text: string }) {
  return (
    <span aria-hidden="true">
      {text.split(" ").map((word, index) => (
        <span key={`${word}-${index}`}>
          <span
            className={styles.word}
            style={motionIndex(index)}
          >
            {word}
          </span>{" "}
        </span>
      ))}
    </span>
  );
}

export function Technologies() {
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
        "[data-scroll-motion]",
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
              entry.intersectionRatio >= 0.2
            ) {
              target.dataset.motionState = "active";
              return;
            }

            if (!entry.isIntersecting) {
              target.dataset.motionState = "waiting";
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
  }, []);

  return (
    <section
      ref={sectionRef}
      id="technologies"
      aria-labelledby="technologies-heading"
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
        className={styles.topPattern}
        aria-hidden="true"
      />

      <div
        className={styles.bottomPattern}
        aria-hidden="true"
      />

      <div className={styles.container}>
        {/* Independently animated section heading */}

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

        {/* Individually observed technology cards */}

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
                {/* Cinematic image reveal */}

                <div className={styles.visual}>
                  <div className={styles.imageFrame}>
                    <Image
                      src={technology.image}
                      alt={technology.alt}
                      fill
                      quality={85}
                      sizes="(max-width: 599px) 100vw, (max-width: 1023px) 50vw, 30vw"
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

                {/* Staggered card content */}

                <div className={styles.cardContent}>
                  <div className={styles.cardHeading}>
                    <div className={styles.iconBox}>
                      <Icon
                        size={30}
                        strokeWidth={1.7}
                        aria-hidden="true"
                      />
                    </div>

                    <div className={styles.cardCopy}>
                      <h3 className={styles.cardTitle}>
                        {technology.title}
                      </h3>

                      <p className={styles.cardDescription}>
                        {technology.description}
                      </p>
                    </div>
                  </div>

                  <div className={styles.cardFooter}>
                    <ul
                      className={styles.tags}
                      aria-label={`${technology.title} specializations`}
                    >
                      {technology.tags.map((tag, index) => (
                        <li
                          key={tag}
                          className={styles.tag}
                          style={motionIndex(index)}
                        >
                          {tag}
                        </li>
                      ))}
                    </ul>

                    <Link
                      href="/#contact"
                      className={styles.cardButton}
                      aria-label={`Discuss ${technology.title} requirements`}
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

        {/* Independently animated section actions */}

        <div
          className={styles.actions}
          data-scroll-motion="actions"
        >
          <Link
            href="/#services"
            className={styles.primaryButton}
          >
            <span>Explore Our Services</span>

            <ArrowUpRight
              size={19}
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/#contact"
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