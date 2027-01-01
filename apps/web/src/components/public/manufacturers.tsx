
"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  ArrowUpRight,
  BriefcaseBusiness,
  Globe2,
  Settings,
  ShieldCheck,
} from "lucide-react";

import { publicNavigation as routes } from "@/lib/public/navigation";

import styles from "./manufacturers.module.scss";

const services = [
  {
    id: "regulatory",
    title: "Manufacturer Market Access",
    description:
      "Local regulatory guidance, documentation and medical device registration support.",
    icon: ShieldCheck,
  },
  {
    id: "bangladesh-desk",
    title: "Bangladesh Desk",
    description:
      "Market entry planning, local representation and business coordination.",
    icon: Globe2,
  },
  {
    id: "tender-project",
    title: "Tender & Project Support",
    description:
      "Explore relevant tender opportunities and healthcare project requirements.",
    icon: BriefcaseBusiness,
  },
  {
    id: "technical-support",
    title: "Technical & After-Sales",
    description:
      "Coordinate technical assistance, service requirements and local support.",
    icon: Settings,
  },
] as const;

function AnimatedWord({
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
          key={index}
          className={styles.letter}
          style={
            {
              "--motion-index": offset + index,
            } as CSSProperties
          }
        >
          {letter}
        </span>
      ))}
    </span>
  );
}

export function Manufacturers() {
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
        "[data-manufacturer-motion]",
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
      id="manufacturers"
      aria-labelledby="manufacturers-heading"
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
        {/* Section heading */}

        <header
          className={styles.header}
          data-manufacturer-motion="heading"
        >
          <div className={styles.eyebrow}>
            <span
              className={styles.statusDot}
              aria-hidden="true"
            />

            For Manufacturers
          </div>

          <h2
            id="manufacturers-heading"
            className={styles.heading}
            aria-label="Expand Your Business in Bangladesh."
          >
            <AnimatedWord text="Expand" />
            {" "}
            <AnimatedWord text="Your" offset={6} />
            {" "}
            <AnimatedWord
              text="Business"
              offset={10}
            />
            {" "}
            <AnimatedWord text="in" offset={18} />
            {" "}

            <span className={styles.highlight}>
              <AnimatedWord
                text="Bangladesh."
                offset={20}
              />
            </span>
          </h2>

          <p className={styles.description}>
            Local expertise for global healthcare
            technology manufacturers exploring
            opportunities in Bangladesh.
          </p>
        </header>

        {/* Editorial content layout */}

        <div className={styles.grid}>
          {/* Manufacturer artwork */}

          <div
            className={styles.visual}
            data-manufacturer-motion="image"
          >
            <div className={styles.imageFrame}>
              <Image
                src="/images/manufacturers/manufacturer-meeting.png"
                alt="Medical technology professionals discussing diagnostic equipment in a modern showroom"
                fill
                quality={85}
                sizes="(max-width: 1023px) 100vw, 48vw"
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
            </div>

            {/* Floating information panel */}

            <div className={styles.glassPanel}>
              <div className={styles.glassIcon}>
                <Globe2
                  size={30}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </div>

              <div className={styles.glassContent}>
                <span>Global to Local</span>

                <h3>Your Bangladesh Desk.</h3>

                <p>
                  Local coordination for global
                  medical technology businesses.
                </p>
              </div>
            </div>
          </div>

          {/* Manufacturer support services */}

          <ul
            className={styles.services}
            aria-label="Manufacturer support services"
          >
            {services.map((service, index) => {
              const Icon = service.icon;

              return (
                <li
                  key={service.id}
                  className={styles.service}
                  data-manufacturer-motion="service"
                  style={
                    {
                      "--motion-index": index,
                    } as CSSProperties
                  }
                >
                  <div className={styles.serviceIcon}>
                    <Icon
                      size={29}
                      strokeWidth={1.7}
                      aria-hidden="true"
                    />
                  </div>

                  <div className={styles.serviceContent}>
                    <h3>{service.title}</h3>

                    <p>{service.description}</p>
                  </div>

                  <span
                    className={styles.serviceNumber}
                    aria-hidden="true"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Market access call to action */}

        <div
          className={styles.cta}
          data-manufacturer-motion="cta"
        >
          <div className={styles.ctaContent}>
            <span className={styles.ctaEyebrow}>
              Your Next Step
            </span>

            <h3>
              Ready to enter the Bangladesh market?
            </h3>

            <p>
              Explore our structured manufacturer
              market access program.
            </p>
          </div>

          <Link
            href={routes.marketAccess}
            className={styles.button}
          >
            <span>Explore Market Access</span>

            <ArrowUpRight
              size={20}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
