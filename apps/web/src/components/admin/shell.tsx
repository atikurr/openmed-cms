"use client";

import Link from "next/link";

import {
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { usePathname } from "next/navigation";

import {
  Bell,
  ChevronRight,
  CircleUserRound,
  Menu,
  PanelLeft,
  Search,
} from "lucide-react";

import {
  DropdownMenu,
  Tooltip,
} from "radix-ui";

import type { Permission } from "@/lib/contracts";

import { Button } from "@/components/ui/button";

import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";

import { ThemeSwitcher } from "./theme";
import { breadcrumbs } from "./navigation";
import { AdminSidebar } from "./sidebar";

import styles from "./shell.module.scss";

/* =========================================================
   CONTENT WORKSPACE TRAIL
========================================================= */

function pageTrail(path: string) {
  if (path.endsWith("/new")) {
    return [
      path.startsWith("/admin/pages/")
        ? "New page"
        : "New draft",
    ];
  }

  if (path.endsWith("/edit")) {
    return ["Edit"];
  }

  if (path.endsWith("/preview")) {
    return ["Preview"];
  }

  return [];
}

/* =========================================================
   ADMIN BREADCRUMBS
========================================================= */

function AdminBreadcrumbs({
  path,
}: {
  path: string;
}) {
  const pages = [
    "Pages",
    "Services",
    "Technologies",
    "Market Access",
  ].find((label) => {
    const route =
      "/admin/" +
      label.toLowerCase().replace(" ", "-");

    return (
      path === route ||
      path.startsWith(route + "/")
    );
  });

  const labels = pages
    ? [
        "Workspace",

        pages,

        ...(path.startsWith(
          "/admin/market-access/packages",
        )
          ? ["Packages"]
          : []),

        ...pageTrail(path),
      ]
    : path.startsWith("/admin/")
      ? [
          "Workspace",

          (
            {
              "/admin/dashboard": "Dashboard",

              "/admin/profile": "Profile",

              "/admin/security": "Security",

              "/admin/news": "News",

              "/admin/media": "Media Library",
            } as Record<string, string>
          )[path] ?? "Account",
        ]
      : breadcrumbs(path);

  return (
    <nav
      aria-label="Breadcrumb"
      className={styles.crumbs}
    >
      <ol>
        {labels.map((label, index) => (
          <li
            key={label}
            aria-current={
              index === labels.length - 1
                ? "page"
                : undefined
            }
          >
            {index > 0 && (
              <ChevronRight
                size={15}
                aria-hidden="true"
              />
            )}

            {label}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* =========================================================
   ADMIN HEADER
========================================================= */

function AdminHeader({
  path,
  compact,
  toggle,
  grants,
}: {
  path: string;
  compact: boolean;
  grants: readonly Permission[];
  toggle: () => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia(
      "(min-width: 1024px)",
    );

    const dismiss = () => setOpen(false);

    desktop.addEventListener(
      "change",
      dismiss,
    );

    return () => {
      desktop.removeEventListener(
        "change",
        dismiss,
      );
    };
  }, []);

  return (
    <header className={styles.header}>
      {/* Desktop sidebar toggle */}

      <Button
        className="hidden lg:inline-flex"
        aria-label={
          compact
            ? "Expand sidebar"
            : "Collapse sidebar"
        }
        aria-expanded={!compact}
        aria-controls="sidebar"
        onClick={toggle}
      >
        <PanelLeft size={20} />
      </Button>

      {/* Mobile navigation */}

      <Sheet
        open={open}
        onOpenChange={setOpen}
      >
        <SheetTrigger asChild>
          <Button
            className="lg:hidden"
            aria-label="Open navigation"
          >
            <Menu size={21} />
          </Button>
        </SheetTrigger>

        <SheetContent className={styles.drawer}>
          <AdminSidebar
            grants={grants}
            path={path}
            close={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>

      {/* Workspace breadcrumb */}

      <AdminBreadcrumbs path={path} />

      {/* Header controls */}

      <div className={styles.actions}>
        <Button
          disabled
          aria-label="Search unavailable"
          className="hidden md:inline-flex"
        >
          <Search size={18} />
        </Button>

        <ThemeSwitcher />

        <Button
          disabled
          aria-label="Notifications unavailable"
          className="hidden sm:inline-flex"
        >
          <Bell size={18} />
        </Button>

        {/* Account dropdown */}

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button
              aria-label={
                path.startsWith("/admin/")
                  ? "Account options"
                  : "Preview options"
              }
              className="bg-accent text-primary"
            >
              <CircleUserRound size={21} />
            </Button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className={styles.options}
              align="end"
              sideOffset={8}
            >
              {path.startsWith("/admin/") ? (
                <>
                  <DropdownMenu.Item asChild>
                    <Link
                      href="/admin/profile"
                      prefetch={false}
                    >
                      Profile
                    </Link>
                  </DropdownMenu.Item>

                  <DropdownMenu.Item asChild>
                    <Link
                      href="/admin/security"
                      prefetch={false}
                    >
                      Session security
                    </Link>
                  </DropdownMenu.Item>
                </>
              ) : (
                <>
                  <DropdownMenu.Label>
                    Design preview
                  </DropdownMenu.Label>

                  <DropdownMenu.Item disabled>
                    Account unavailable
                  </DropdownMenu.Item>
                </>
              )}

              <DropdownMenu.Item asChild>
                <a href="#workspace">
                  Skip to workspace
                </a>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}

/* =========================================================
   RESPONSIVE ADMIN SHELL
========================================================= */

export function AdminShell({
  children,
  grants = [],
}: {
  children: ReactNode;
  grants?: readonly Permission[];
}) {
  const path = usePathname();

  const [compact, setCompact] = useState(false);

  return (
    <Tooltip.Provider delayDuration={350}>
      <div
        className={styles.shell}
        data-admin=""
        data-compact={compact}
      >
        {/* Keyboard accessibility */}

        <a
          className={styles.skip}
          href="#workspace"
        >
          Skip to workspace
        </a>

        {/* Desktop sidebar */}

        <aside
          id="sidebar"
          className={styles.sidebar}
        >
          <AdminSidebar
            grants={grants}
            path={path}
            compact={compact}
          />
        </aside>

        {/* Main administration workspace */}

        <div className="min-w-0">
          <AdminHeader
            grants={grants}
            path={path}
            compact={compact}
            toggle={() =>
              setCompact((value) => !value)
            }
          />

          <main
            id="workspace"
            tabIndex={-1}
            className={styles.workspace}
          >
            {children}
          </main>
        </div>
      </div>
    </Tooltip.Provider>
  );
}