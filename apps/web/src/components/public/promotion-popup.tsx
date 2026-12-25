"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  ArrowRight,
  ClipboardCheck,
  ShieldCheck,
  X,
} from "lucide-react";

import styles from "./promotion-popup.module.scss";

const SESSION_KEY = "openmed.registration-promotion.v1";
const OPEN_DELAY = 300;

export function PromotionPopup() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const previousFocusRef = useRef<HTMLElement | null>(
    null,
  );

  const previousOverflowRef = useRef<string | null>(
    null,
  );

  const closeTimerRef = useRef<number | null>(null);

  function restorePage() {
    if (previousOverflowRef.current !== null) {
      document.body.style.overflow =
        previousOverflowRef.current;

      previousOverflowRef.current = null;
    }

    const previousFocus = previousFocusRef.current;

    if (previousFocus?.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }

    previousFocusRef.current = null;
  }

  function closePopup() {
    const dialog = dialogRef.current;

    if (!dialog?.open) {
      return;
    }

    if (dialog.dataset.closing === "true") {
      return;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reducedMotion) {
      dialog.close();
      restorePage();
      return;
    }

    dialog.dataset.closing = "true";

    closeTimerRef.current = window.setTimeout(() => {
      if (dialog.open) {
        dialog.close();
      }

      delete dialog.dataset.closing;

      closeTimerRef.current = null;

      restorePage();
    }, 220);
  }

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    try {
      if (window.sessionStorage.getItem(SESSION_KEY)) {
        return;
      }
    } catch {
      // Continue when session storage is unavailable.
    }

    const openTimer = window.setTimeout(() => {
      if (!dialog.isConnected || dialog.open) {
        return;
      }

      try {
        if (window.sessionStorage.getItem(SESSION_KEY)) {
          return;
        }
      } catch {
        // Storage may be blocked by browser settings.
      }

      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

      try {
        dialog.showModal();
      } catch {
        previousFocusRef.current = null;
        return;
      }

      previousOverflowRef.current =
        document.body.style.overflow;

      document.body.style.overflow = "hidden";

      try {
        window.sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        // The popup remains usable without storage.
      }
    }, OPEN_DELAY);

    return () => {
      window.clearTimeout(openTimer);

      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);

        closeTimerRef.current = null;
      }

      if (dialog.open) {
        dialog.close();
      }

      delete dialog.dataset.closing;

      if (previousOverflowRef.current !== null) {
        document.body.style.overflow =
          previousOverflowRef.current;

        previousOverflowRef.current = null;
      }

      const previousFocus = previousFocusRef.current;

      if (previousFocus?.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }

      previousFocusRef.current = null;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="promotion-title"
      aria-describedby="promotion-description"
      onCancel={(event) => {
        event.preventDefault();
        closePopup();
      }}
      onClose={restorePage}
    >
      <div className={styles.panel}>
        <div
          className={styles.graphics}
          aria-hidden="true"
        >
          <span className={styles.topGlow} />
          <span className={styles.bottomGlow} />

          <svg
            className={styles.bottomWave}
            viewBox="0 0 900 150"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0 150C200 80 310 70 460 110C620 150 740 65 900 25V150H0Z"
              fill="#18B185"
              opacity=".12"
            />

            <path
              d="M440 150C610 50 780 100 900 0V150H440Z"
              fill="#18B185"
              opacity=".85"
            />

            <path
              d="M600 150C730 90 820 105 900 55V150H600Z"
              fill="#087354"
              opacity=".3"
            />
          </svg>
        </div>

        <button
          type="button"
          className={styles.closeButton}
          onClick={closePopup}
          aria-label="Close promotional popup"
          autoFocus
        >
          <X size={23} aria-hidden="true" />
        </button>

        <div className={styles.layout}>
          <div className={styles.content}>
            <div className={styles.brand}>
              <Image
                src="/images/brand/logo.svg"
                alt="OpenMed Solutions"
                width={190}
                height={65}
                className={styles.logo}
              />
            </div>

            <span
              className={styles.accentLine}
              aria-hidden="true"
            />

            <h2
              id="promotion-title"
              className={styles.heading}
            >
              <span className={styles.headingLine}>
                Medical Device
              </span>

              <span className={styles.headingLine}>
                Registration in
              </span>

              <span
                className={`${styles.headingLine} ${styles.highlight}`}
              >
                Bangladesh
              </span>
            </h2>

            <p
              id="promotion-description"
              className={styles.description}
            >
              Professional regulatory guidance,
              documentation, application coordination
              and local registration support for
              medical devices in Bangladesh.
            </p>

            <div className={styles.actions}>
              <Link
                href="/medical-device-registration"
                className={styles.primaryButton}
                onClick={() => {
                  dialogRef.current?.close();
                  restorePage();
                }}
              >
                Explore Registration

                <ArrowRight
                  size={19}
                  aria-hidden="true"
                />
              </Link>

              <button
                type="button"
                className={styles.secondaryButton}
                onClick={closePopup}
              >
                Not Now
              </button>
            </div>
          </div>

          <div className={styles.visual}>
            <div
              className={styles.magentaRing}
              aria-hidden="true"
            />

            <div
              className={styles.greenRing}
              aria-hidden="true"
            />

            <figure className={styles.imageFrame}>
              <Image
                src="/images/popup/medical-device-registration.png"
                alt="Illustrative medical imaging equipment in a modern clinical environment"
                fill
                quality={85}
                sizes="(max-width: 639px) 260px, 440px"
                className={styles.medicalImage}
              />
            </figure>

            <div
              className={styles.complianceIcon}
              aria-hidden="true"
            >
              <ClipboardCheck
                className={styles.clipboardIcon}
                size={39}
                strokeWidth={1.7}
              />

              <ShieldCheck
                className={styles.shieldIcon}
                size={27}
                strokeWidth={1.8}
              />
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}