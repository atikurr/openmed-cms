"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Mail,
  MapPin,
  Phone,
} from "lucide-react";

import styles from "./footer.module.scss";

const copyrightYear = 2026;

const quickLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/#about" },
  { label: "Our Services", href: "/#services" },
  { label: "Technologies", href: "/#technologies" },
  { label: "Blog & Insights", href: "/#insights" },
  { label: "Contact Us", href: "/#contact" },
];

const healthcareServices = [
  {
    label: "Medical Device Registration",
    href: "/medical-device-registration",
  },
  {
    label: "Market Access Program",
    href: "/#market-access",
  },
  {
    label: "Technical & After-Sales",
    href: "/#manufacturers",
  },
  {
    label: "Tender & Project Support",
    href: "/#traders-epc",
  },
  {
    label: "Service Packages",
    href: "/#service-packages",
  },
];

const otherServices = [
  {
    label: "For Manufacturers",
    href: "/#manufacturers",
  },
  {
    label: "For Traders & EPC",
    href: "/#traders-epc",
  },
  {
    label: "Hospital & Laboratory Support",
    href: "/#other-service-hospitals",
  },
  {
    label: "Hospital & Doctor Branding",
    href: "/#other-service-doctor-branding",
  },
  {
    label: "Device Supplier Support",
    href: "/#other-service-device-suppliers",
  },
  {
    label: "OpenMed Academy",
    href: "/#other-service-academy",
  },
];

type FooterLink = {
  label: string;
  href: string;
};

type FooterLinksProps = {
  title: string;
  links: FooterLink[];
};

function FooterLinks({
  title,
  links,
}: FooterLinksProps) {
  return (
    <nav
      className={styles.linkColumn}
      aria-label={title}
    >
      <h2 className={styles.columnTitle}>
        {title}
      </h2>

      <ul className={styles.links}>
        {links.map((link) => (
          <li key={link.label}>
            <Link href={link.href}>
              <ChevronRight
                size={14}
                aria-hidden="true"
              />
              <span>{link.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer() {
  const footerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = footerRef.current;

    if (!element || !("IntersectionObserver" in window)) {
      return;
    }

    const footer: HTMLElement = element;

    const preference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    let observer: IntersectionObserver | undefined;

    function configureObserver() {
      observer?.disconnect();
      delete footer.dataset.footerState;

      if (preference.matches) {
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];

          if (!entry) {
            return;
          }

          if (entry.isIntersecting) {
            footer.dataset.footerState = "active";
          } else {
            delete footer.dataset.footerState;
          }
        },
        { threshold: 0 },
      );

      observer.observe(footer);
    }

    configureObserver();

    preference.addEventListener(
      "change",
      configureObserver,
    );

    return () => {
      observer?.disconnect();

      preference.removeEventListener(
        "change",
        configureObserver,
      );

      delete footer.dataset.footerState;
    };
  }, []);

  return (
    <footer
      ref={footerRef}
      className={styles.footer}
    >
      <div
        className={styles.graphics}
        aria-hidden="true"
      >
        <svg
          className={styles.wave}
          viewBox="0 0 1440 140"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 70C260 160 410 0 720 55C1000 105 1200 15 1440 40V140H0Z"
            fill="#18B185"
            opacity=".05"
          />

          <path
            d="M0 100C300 35 440 155 760 90C1050 30 1250 130 1440 60V140H0Z"
            fill="#18B185"
            opacity=".07"
          />
        </svg>
      </div>

      <div className={styles.container}>
        <div className={styles.grid}>
          <div className={styles.brandColumn}>
            <Link
              href="/"
              className={styles.logo}
              aria-label="OpenMed Solutions home"
            >
              <Image
                src="/images/brand/logo.svg"
                alt="OpenMed Solutions"
                width={210}
                height={70}
                className={styles.logoImage}
              />
            </Link>

            <p className={styles.description}>
              Your healthcare business partner in
              Bangladesh, supporting medical device
              registration, market access, technical
              support and healthcare technology projects.
            </p>

            <Link
              href="/#contact"
              className={styles.businessLink}
            >
              Discuss Business Opportunities

              <ArrowUpRight
                size={16}
                aria-hidden="true"
              />
            </Link>
          </div>

          <FooterLinks
            title="Quick Links"
            links={quickLinks}
          />

          <FooterLinks
            title="Healthcare Services"
            links={healthcareServices}
          />

          <FooterLinks
            title="Other Services"
            links={otherServices}
          />

          <div className={styles.contactColumn}>
            <h2 className={styles.columnTitle}>
              Contact Information
            </h2>

            <address className={styles.contactList}>
              <div className={styles.contactItem}>
                <MapPin
                  size={19}
                  aria-hidden="true"
                />

                <span>
                  House: Rose Garden, 8B,
                  <br />
                  West Nandi Para, Khilgaon,
                  <br />
                  Dhaka, Bangladesh
                </span>
              </div>

              <div className={styles.contactItem}>
                <Phone
                  size={18}
                  aria-hidden="true"
                />

                <a href="tel:+8801970040259">
                  +880 1970-040259
                </a>
              </div>

              <div className={styles.contactItem}>
                <Mail
                  size={19}
                  aria-hidden="true"
                />

                <a href="mailto:openmedsolutions@gmail.com">
                  openmedsolutions@gmail.com
                </a>
              </div>
            </address>
          </div>
        </div>

        <div className={styles.bottom}>
          <p>
            © {copyrightYear} OpenMed Solutions.
            All rights reserved.
          </p>

          <div className={styles.bottomLinks}>
            <Link href="/#about">
              About OpenMed
            </Link>

            <span aria-hidden="true" />

            <Link href="/#contact">
              Contact Us
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}