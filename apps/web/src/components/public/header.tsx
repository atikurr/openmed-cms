
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import {
  ArrowUpRight,
  Mail,
  Menu,
  X,
} from "lucide-react";

import {
  BreakingNews,
  type Announcement,
} from "./breaking-news";

import { Navbar } from "./navbar";

import { publicNavigation as routes } from "@/lib/public/navigation";

import styles from "./header.module.scss";

type Props = {
  announcements?: readonly Announcement[];
};

export function Header({
  announcements,
}: Props) {
  const [open, setOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);

  const toggleRef =
    useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleEscape(
      event: KeyboardEvent,
    ) {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented
      ) {
        setOpen(false);

        toggleRef.current?.focus();
      }
    }

    function handleOutside(
      event: PointerEvent,
    ) {
      if (
        event.target instanceof Node &&
        !headerRef.current?.contains(
          event.target,
        )
      ) {
        setOpen(false);
      }
    }

    window.addEventListener(
      "keydown",
      handleEscape,
    );

    window.addEventListener(
      "pointerdown",
      handleOutside,
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleEscape,
      );

      window.removeEventListener(
        "pointerdown",
        handleOutside,
      );
    };
  }, [open]);

  useEffect(() => {
    const desktop = window.matchMedia(
      "(min-width: 1280px)",
    );

    function handleViewportChange(
      event: MediaQueryListEvent,
    ) {
      if (event.matches) {
        setOpen(false);
      }
    }

    desktop.addEventListener(
      "change",
      handleViewportChange,
    );

    return () => {
      desktop.removeEventListener(
        "change",
        handleViewportChange,
      );
    };
  }, []);

  function closeNavigation() {
    setOpen(false);
  }

  return (
    <header
      ref={headerRef}
      className={styles.header}
    >
      <BreakingNews
        announcements={announcements}
      />

      <div className={styles.headerInner}>
        <Link
          href={routes.home}
          className={styles.brand}
          aria-label="OpenMed Solutions home"
          onClick={closeNavigation}
        >
          <Image
            src="/images/brand/logo.svg"
            alt="OpenMed Solutions"
            width={198}
            height={60}
            className={styles.brandLogo}
            unoptimized
          />
        </Link>

        <button
          ref={toggleRef}
          type="button"
          className={styles.menuToggle}
          aria-label={
            open
              ? "Close menu"
              : "Open menu"
          }
          aria-expanded={open}
          aria-controls="public-navigation"
          onClick={() => {
            setOpen(
              (current) => !current,
            );
          }}
        >
          {open ? (
            <X
              size={23}
              aria-hidden="true"
            />
          ) : (
            <Menu
              size={23}
              aria-hidden="true"
            />
          )}
        </button>

        <Navbar
          open={open}
          onNavigate={closeNavigation}
        />

        <Link
          href={routes.contact}
          className={styles.contactButton}
          onClick={closeNavigation}
        >
          <Mail
            size={16}
            aria-hidden="true"
          />

          <span>Free Market Assessment</span>

          <ArrowUpRight
            size={16}
            aria-hidden="true"
          />
        </Link>
      </div>
    </header>
  );
}
