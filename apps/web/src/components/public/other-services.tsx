
"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Hospital,
  Stethoscope,
  Layers,
  GraduationCap,
} from "lucide-react";

import styles from "./other-services.module.scss";

const services = [
  {
    id: "hospitals",
    number: "01",
    title: "Hospitals",
    description:
      "Hospital and lab planning, price benchmarking.",
    image: "/images/other-services/hospitals.png",
    alt: "Illustration of a modern hospital building",
    icon: Hospital,
    accent: "green",
  },
  {
    id: "doctor-branding",
    number: "02",
    title: "Hospital & Doctor Branding",
    description:
      "Google profiles, patient campaigns, doctor pages.",
    image: "/images/other-services/doctor-branding.png",
    alt: "Illustrative image of a doctor working on a laptop",
    icon: Stethoscope,
    accent: "pink",
  },
  {
    id: "device-suppliers",
    number: "03",
    title: "Device Suppliers",
    description:
      "Sales training, tender database, AI sales assistant.",
    image: "/images/other-services/device-suppliers.png",
    alt: "Illustrative medical equipment showroom",
    icon: Layers,
    accent: "pink",
  },
  {
    id: "academy",
    number: "04",
    title: "OpenMed Academy",
    description:
      "Equipment and career training.",
    image: "/images/other-services/academy.png",
    alt: "Illustrative medical equipment training session",
    icon: GraduationCap,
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
        viewBox="0 0 300 150"
        fill="none"
        focusable="false"
      >
        <path
          d="M10 -30 C90 85 190 135 320 90"
          stroke="currentColor"
          strokeWidth="1.2"
        />

        <path
          d="M35 -30 C110 70 205 110 320 70"
          stroke="currentColor"
          strokeWidth="1.2"
        />
      </svg>

      <svg
        className={styles.bottomCurve}
        viewBox="0 0 300 150"
        fill="none"
        focusable="false"
      >
        <path
          d="M-30 25 C100 45 200 100 290 180"
          stroke="currentColor"
          strokeWidth="1.2"
        />

        <path
          d="M-30 45 C100 65 200 120 290 200"
          stroke="currentColor"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}

export function OtherServices() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = sectionRef.current;

    if (!element || !("IntersectionObserver" in window)) {
      return;
    }

    const section: HTMLElement = element;

    const targets = Array.from(
      section.querySelectorAll<HTMLElement>(
        "[data-other-motion]",
      ),
    );

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    let observer: IntersectionObserver | undefined;

    function resetMotion() {
      targets.forEach((target) => {
        delete target.dataset.otherState;
      });
    }

    function configureMotion() {
      observer?.disconnect();

      resetMotion();

      if (preference.matches) {
        return;
      }

      // Observe stable wrappers so animated children
      // cannot affect intersection calculations.
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const target = entry.target as HTMLElement;

            if (entry.isIntersecting) {
              target.dataset.otherState = "active";
            } else {
              delete target.dataset.otherState;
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
      id="other-services"
      className={styles.section}
      aria-labelledby="other-services-heading"
    >
      <BackgroundGraphics />

      <div className={styles.container}>
        <header
          className={styles.header}
          data-other-motion="header"
        >
          <div className={styles.eyebrow}>
            <span>Other Services</span>

            <span
              className={styles.eyebrowLine}
              aria-hidden="true"
            />
          </div>

          <h2
            id="other-services-heading"
            className={styles.heading}
            aria-label="Additional Support for the Healthcare Ecosystem"
          >
            <AnimatedText text="Additional Support for the" />

            {" "}

            <span className={styles.highlight}>
              <AnimatedText
                text="Healthcare Ecosystem"
                offset={23}
              />
            </span>
          </h2>

          <p className={styles.description}>
            For hospitals, doctors and local device
            suppliers in Bangladesh.
          </p>
        </header>

        <ul className={styles.grid}>
          {services.map((service, index) => {
            const Icon = service.icon;

            return (
              <li
                key={service.id}
                id={`other-service-${service.id}`}
                className={[
                  styles.card,
                  service.accent === "green"
                    ? styles.greenCard
                    : styles.pinkCard,
                ].join(" ")}
                data-other-motion="card"
                style={
                  {
                    "--card-index": index,
                  } as CSSProperties
                }
              >
                <article className={styles.cardSurface}>
                  <div
                    className={styles.imageAccent}
                    aria-hidden="true"
                  />

                  <div className={styles.visual}>
                    <div className={styles.imageMask}>
                      <div className={styles.imageInner}>
                        <Image
                          src={service.image}
                          alt={service.alt}
                          fill
                          quality={85}
                          sizes="(max-width: 599px) 90vw, (max-width: 1023px) 45vw, 340px"
                          className={styles.image}
                        />
                      </div>

                      <div
                        className={styles.imageShine}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className={styles.content}>
                    <div
                      className={styles.iconBox}
                      aria-hidden="true"
                    >
                      <Icon size={32} strokeWidth={1.8} />
                    </div>

                    <h3 className={styles.cardTitle}>
                      <span
                        className={styles.number}
                        aria-hidden="true"
                      >
                        {service.number}.
                      </span>

                      {" "}

                      {service.title}
                    </h3>

                    <p className={styles.cardDescription}>
                      {service.description}
                    </p>

                    <div className={styles.actions}>
                      <Link
                        href="/#contact"
                        className={styles.button}
                        aria-label={`Learn more about ${service.title}: contact OpenMed Solutions`}
                      >
                        <span>Learn More</span>

                        <ArrowRight
                          size={18}
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
