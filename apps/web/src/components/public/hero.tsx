
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  ArrowUpRight,
  ChartNoAxesColumnIncreasing,
  Handshake,
  Headset,
  Pause,
  Play,
  ShieldCheck,
  Users,
} from "lucide-react";

import { publicNavigation as routes } from "@/lib/public/navigation";

import styles from "./hero.module.scss";

const benefits = [
  {
    id: "regulatory",
    icon: ShieldCheck,
    title: "Regulatory Support",
  },
  {
    id: "market-access",
    icon: ChartNoAxesColumnIncreasing,
    title: "Market Access",
  },
  {
    id: "partnership",
    icon: Handshake,
    title: "Local Partnership",
  },
  {
    id: "technical",
    icon: Headset,
    title: "Technical & After-Sales",
  },
] as const;

const words = [
  "Regulatory Support.",
  "Market Access.",
  "Local Partnership.",
  "Technical & After-Sales.",
] as const;

const typingSpeed = 85;
const deletingSpeed = 45;
const holdDuration = 1800;
const nextWordDelay = 300;

type TypingPhase =
  | "typing"
  | "holding"
  | "deleting"
  | "waiting";

type TypingState = {
  wordIndex: number;
  characterIndex: number;
  phase: TypingPhase;
};

function Typewriter() {
  const [paused, setPaused] = useState(false);

  const [reducedMotion, setReducedMotion] =
    useState(false);

  const [state, setState] =
    useState<TypingState>({
      wordIndex: 0,
      characterIndex: 0,
      phase: "typing",
    });

  const currentWord = words[state.wordIndex];

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const handleMotionPreference = () => {
      setReducedMotion(mediaQuery.matches);
    };

    handleMotionPreference();

    mediaQuery.addEventListener(
      "change",
      handleMotionPreference,
    );

    return () => {
      mediaQuery.removeEventListener(
        "change",
        handleMotionPreference,
      );
    };
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) {
      return;
    }

    let delay: number;

    switch (state.phase) {
      case "typing":
        delay = typingSpeed;
        break;

      case "holding":
        delay = holdDuration;
        break;

      case "deleting":
        delay = deletingSpeed;
        break;

      case "waiting":
        delay = nextWordDelay;
        break;
    }

    const timer = window.setTimeout(() => {
      setState((previous) => {
        const word =
          words[previous.wordIndex];

        switch (previous.phase) {
          case "typing": {
            const nextCharacter = Math.min(
              previous.characterIndex + 1,
              word.length,
            );

            return {
              ...previous,
              characterIndex: nextCharacter,
              phase:
                nextCharacter === word.length
                  ? "holding"
                  : "typing",
            };
          }

          case "holding":
            return {
              ...previous,
              phase: "deleting",
            };

          case "deleting": {
            const nextCharacter = Math.max(
              previous.characterIndex - 1,
              0,
            );

            return {
              ...previous,
              characterIndex: nextCharacter,
              phase:
                nextCharacter === 0
                  ? "waiting"
                  : "deleting",
            };
          }

          case "waiting":
            return {
              wordIndex:
                (previous.wordIndex + 1) %
                words.length,
              characterIndex: 0,
              phase: "typing",
            };
        }
      });
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [state, paused, reducedMotion]);

  const displayedText = reducedMotion
    ? words[0]
    : currentWord.slice(
        0,
        state.characterIndex,
      );

  return (
    <div className={styles.motionRow}>
      <div
        className={styles.wordWindow}
        aria-hidden="true"
      >
        <span className={styles.wordMeasure}>
          Technical & After-Sales.
        </span>

        <span className={styles.typewriter}>
          <span>{displayedText}</span>

          {!reducedMotion && (
            <span
              className={`${styles.caret} ${
                paused ? styles.caretPaused : ""
              }`}
            />
          )}
        </span>
      </div>

      {!reducedMotion && (
        <button
          type="button"
          className={styles.motionControl}
          aria-label={
            paused
              ? "Resume text animation"
              : "Pause text animation"
          }
          onClick={() => {
            setPaused((current) => !current);
          }}
        >
          {paused ? (
            <Play
              size={14}
              aria-hidden="true"
            />
          ) : (
            <Pause
              size={14}
              aria-hidden="true"
            />
          )}
        </button>
      )}
    </div>
  );
}

export function Hero() {
  return (
    <section
      className={styles.hero}
      aria-labelledby="hero-heading"
    >
      <div className={styles.artwork}>
        <Image
          src="/images/hero/hero-medtech.png"
          alt=""
          fill
          preload
          sizes="(max-width: 1023px) 100vw, 58vw"
          className={styles.artworkImage}
        />
      </div>

      <div className={styles.container}>
        <div className={styles.content}>
          <div className={styles.eyebrow}>
            <span
              className={styles.statusDot}
              aria-hidden="true"
            />

            Global Technology. Local Expertise.
          </div>

          <h1
            id="hero-heading"
            className={styles.heading}
          >
            <span className={styles.line}>
              <span className={styles.lineText}>
                Bring Your Medical
              </span>
            </span>{" "}

            <span className={styles.line}>
              <span className={styles.lineText}>
                Technology to
              </span>
            </span>{" "}

            <span
              className={`${styles.line} ${styles.highlight}`}
            >
              <span className={styles.lineText}>
                Bangladesh.
              </span>
            </span>
          </h1>

          <Typewriter />

          <p className={styles.description}>
            Connecting global medical technology
            manufacturers with Bangladesh through
            regulatory support, market access and
            local business development.
          </p>

          <div className={styles.actions}>
            <Link
              href={routes.services}
              className={styles.primaryButton}
            >
              Explore Our Services

              <ArrowUpRight
                size={19}
                aria-hidden="true"
              />
            </Link>

            <Link
              href={routes.marketAccess}
              className={styles.secondaryButton}
            >
              <Users
                size={19}
                aria-hidden="true"
              />

              For Manufacturers
            </Link>
          </div>

          <ul
            className={styles.benefits}
            aria-label="Our areas of support"
          >
            {benefits.map((benefit) => {
              const Icon = benefit.icon;

              return (
                <li
                  key={benefit.id}
                  className={styles.benefit}
                >
                  <Icon
                    size={22}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />

                  <span>{benefit.title}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
