
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import {
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Cpu,
  Factory,
  Globe,
  GraduationCap,
  Handshake,
  Headset,
  Hospital,
  Layers,
  LayoutGrid,
  Mail,
  PackageCheck,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

import { publicNavigation as routes } from "@/lib/public/navigation";

import styles from "./header.module.scss";

type NavigationLink = {
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
};

type NavigationGroup = {
  type: "dropdown";
  id: string;
  label: string;
  icon: LucideIcon;
  links: readonly NavigationLink[];
};

type NavigationItem = {
  type: "link";
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
};

type NavigationEntry =
  | NavigationGroup
  | NavigationItem;

const navigation: readonly NavigationEntry[] = [
  {
    type: "dropdown",
    id: "services",
    label: "Services",
    icon: Layers,
    links: [
      {
        label: "All Services",
        description:
          "Explore our healthcare business services",
        href: routes.services,
        icon: LayoutGrid,
      },
      {
        label: "Medical Device Registration",
        description:
          "Regulatory and documentation support",
        href: routes.medicalDeviceRegistration,
        icon: ClipboardCheck,
      },
      {
        label: "Healthcare Business Support",
        description:
          "Local business development",
        href: routes.sections.services,
        icon: BriefcaseBusiness,
      },
      {
        label: "Technology Specializations",
        description:
          "Explore our healthcare technology sectors",
        href: routes.technologies,
        icon: Cpu,
      },
      {
        label: "Technical & After-Sales",
        description:
          "Technical coordination and support",
        href: routes.manufacturers,
        icon: Headset,
      },
    ],
  },
  {
    type: "link",
    id: "manufacturers",
    label: "Manufacturers",
    href: routes.manufacturers,
    icon: Factory,
  },
  {
    type: "link",
    id: "market-access",
    label: "Market Access Program",
    href: routes.marketAccess,
    icon: Globe,
  },
  {
    type: "link",
    id: "traders-epc",
    label: "Traders & EPC",
    href: routes.tradersEpc,
    icon: Handshake,
  },
  {
    type: "link",
    id: "about",
    label: "About",
    href: routes.about,
    icon: Building2,
  },
  {
    type: "dropdown",
    id: "other-services",
    label: "Other Services",
    icon: LayoutGrid,
    links: [
      {
        label: "All Other Services",
        description:
          "Additional healthcare business support",
        href: routes.otherServices,
        icon: LayoutGrid,
      },
      {
        label: "Hospitals",
        description:
          "Hospital and lab planning, price benchmarking",
        href: routes.hospitals,
        icon: Hospital,
      },
      {
        label: "Hospital & Doctor Branding",
        description:
          "Google profiles, patient campaigns and doctor pages",
        href: routes.doctorBranding,
        icon: Stethoscope,
      },
      {
        label: "Device Suppliers",
        description:
          "Sales training, tender database and AI sales assistant",
        href: routes.deviceSuppliers,
        icon: PackageCheck,
      },
      {
        label: "OpenMed Academy",
        description:
          "Equipment and career training",
        href: routes.academy,
        icon: GraduationCap,
      },
    ],
  },
];

type Props = {
  open: boolean;
  onNavigate: () => void;
};

export function Navbar({
  open,
  onNavigate,
}: Props) {
  const navRef = useRef<HTMLElement>(null);

  const [active, setActive] =
    useState<string | null>(null);

  useEffect(() => {
    function handleOutside(
      event: PointerEvent,
    ) {
      if (
        event.target instanceof Node &&
        !navRef.current?.contains(event.target)
      ) {
        setActive(null);
      }
    }

    const desktop = window.matchMedia(
      "(min-width: 1280px)",
    );

    function handleViewportChange() {
      setActive(null);
    }

    window.addEventListener(
      "pointerdown",
      handleOutside,
    );

    desktop.addEventListener(
      "change",
      handleViewportChange,
    );

    return () => {
      window.removeEventListener(
        "pointerdown",
        handleOutside,
      );

      desktop.removeEventListener(
        "change",
        handleViewportChange,
      );
    };
  }, []);

  function closeNavigation() {
    setActive(null);
    onNavigate();
  }

  return (
    <nav
      ref={navRef}
      id="public-navigation"
      aria-label="Main navigation"
      className={`${styles.navigation} ${
        open ? styles.navigationOpen : ""
      }`}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          active
        ) {
          event.stopPropagation();

          const trigger =
            event.currentTarget.querySelector(
              `button[aria-controls="nav-${active}"]`,
            );

          setActive(null);

          if (
            trigger instanceof HTMLButtonElement
          ) {
            trigger.focus();
          }
        }
      }}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget,
          )
        ) {
          setActive(null);
        }
      }}
    >
      {navigation.map((item) => {
        const ItemIcon = item.icon;

        if (item.type === "link") {
          return (
            <Link
              key={item.id}
              href={item.href}
              className={styles.navLink}
              onClick={closeNavigation}
            >
              <ItemIcon
                size={17}
                aria-hidden="true"
              />

              <span>{item.label}</span>
            </Link>
          );
        }

        const expanded =
          active === item.id;

        return (
          <div
            key={item.id}
            className={styles.navGroup}
          >
            <button
              type="button"
              className={styles.navTrigger}
              aria-expanded={expanded}
              aria-controls={`nav-${item.id}`}
              onClick={() => {
                setActive(
                  expanded ? null : item.id,
                );
              }}
            >
              <ItemIcon
                size={17}
                aria-hidden="true"
              />

              <span>{item.label}</span>

              <ChevronDown
                size={13}
                aria-hidden="true"
                className={`${styles.chevron} ${
                  expanded
                    ? styles.chevronOpen
                    : ""
                }`}
              />
            </button>

            <div
              id={`nav-${item.id}`}
              className={styles.dropdown}
              hidden={!expanded}
            >
              <div
                className={styles.dropdownHeading}
              >
                {item.label}
              </div>

              {item.links.map((link) => {
                const LinkIcon = link.icon;

                return (
                  <Link
                    key={link.label}
                    href={link.href}
                    className={styles.dropdownItem}
                    onClick={closeNavigation}
                  >
                    <span
                      className={styles.dropdownIcon}
                    >
                      <LinkIcon
                        size={20}
                        aria-hidden="true"
                      />
                    </span>

                    <span
                      className={styles.dropdownContent}
                    >
                      <span
                        className={styles.dropdownTitle}
                      >
                        {link.label}
                      </span>

                      <span
                        className={styles.dropdownDescription}
                      >
                        {link.description}
                      </span>
                    </span>

                    <ArrowUpRight
                      size={15}
                      aria-hidden="true"
                      className={styles.dropdownArrow}
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}

      <Link
        href={routes.contact}
        className={styles.mobileContact}
        onClick={closeNavigation}
      >
        <Mail
          size={17}
          aria-hidden="true"
        />

        <span>Free Market Assessment</span>

        <ArrowUpRight
          size={16}
          aria-hidden="true"
        />
      </Link>
    </nav>
  );
}
