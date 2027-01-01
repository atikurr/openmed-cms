
"use client";

import {
  type ReactNode,
  useEffect,
  useRef,
} from "react";

import {
  refreshSession,
  validateSession,
  tabId,
} from "@/lib/auth-client";

import type { Account } from "@/lib/contracts";

const CHECK_INTERVAL = 60_000;
const REFRESH_INTERVAL = 60_000;
const ACTIVITY_WINDOW = 60_000;

function sameAccess(
  current: Account,
  expected: Account,
): boolean {
  return (
    current.id === expected.id &&
    [...current.permissions].sort().join() ===
      [...expected.permissions].sort().join() &&
    [...current.roles].sort().join() ===
      [...expected.roles].sort().join()
  );
}

export function SessionBoundary({
  actor,
  children,
}: {
  actor: Account;
  children: ReactNode;
}) {
  const view = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = view.current;

    let live = true;
    let expired = false;
    let busy = false;
    let sequence = 0;

    let lastActivity = 0;
    let lastRefresh = 0;

    const production =
      process.env.NODE_ENV === "production";

    const expire = () => {
      if (!live || expired) {
        return;
      }

      expired = true;
      sequence++;

      if (node) {
        node.hidden = true;
      }

      location.replace(
        "/admin/login?expired=1",
      );
    };

    const hide = () => {
      sequence++;

      if (node) {
        node.hidden = true;
      }
    };

    const check = async (
      allowRefresh = false,
    ) => {
      if (
        !live ||
        expired ||
        busy ||
        document.hidden
      ) {
        return;
      }

      busy = true;

      const attempt = sequence;
      const now = Date.now();

      const shouldRefresh =
        production &&
        allowRefresh &&
        lastActivity > 0 &&
        now - lastActivity < ACTIVITY_WINDOW &&
        now - lastRefresh >= REFRESH_INTERVAL;

      try {
        const current = shouldRefresh
          ? await refreshSession()
          : await validateSession();

        if (
          !live ||
          expired ||
          attempt !== sequence ||
          document.hidden
        ) {
          return;
        }

        if (!sameAccess(current, actor)) {
          expire();
          return;
        }

        if (shouldRefresh) {
          lastRefresh = Date.now();
        }

        if (node) {
          node.hidden = false;
        }
      } catch {
        if (
          live &&
          !expired &&
          attempt === sequence
        ) {
          expire();
        }
      } finally {
        busy = false;

        if (
          live &&
          !expired &&
          attempt !== sequence &&
          !document.hidden
        ) {
          void check(false);
        }
      }
    };

    const activity = (event: Event) => {
      if (
        !live ||
        expired ||
        document.hidden ||
        !event.isTrusted
      ) {
        return;
      }

      lastActivity = Date.now();

      if (
        production &&
        lastActivity - lastRefresh >=
          REFRESH_INTERVAL
      ) {
        void check(true);
      }
    };

    const visibility = () => {
      hide();

      lastActivity = 0;

      if (!document.hidden) {
        void check(false);
      }
    };

    const restore = () => {
      hide();

      lastActivity = 0;

      void check(false);
    };

    const pageHide = () => {
      lastActivity = 0;

      hide();
    };

    const channel = new BroadcastChannel(
      "openmed-auth",
    );

    channel.onmessage = (event) => {
      if (event.data !== tabId()) {
        expire();
      }
    };

    const events = [
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
    ] as const;

    for (const event of events) {
      window.addEventListener(
        event,
        activity,
        {
          passive: true,
          capture: true,
        },
      );
    }

    window.addEventListener(
      "pagehide",
      pageHide,
    );

    window.addEventListener(
      "pageshow",
      restore,
    );

    document.addEventListener(
      "visibilitychange",
      visibility,
    );

    const timer = window.setInterval(
      () => {
        if (!document.hidden) {
          void check(false);
        }
      },
      CHECK_INTERVAL,
    );

    if (document.hidden) {
      hide();
    } else {
      void check(false);
    }

    return () => {
      live = false;

      sequence++;

      window.clearInterval(timer);

      channel.close();

      for (const event of events) {
        window.removeEventListener(
          event,
          activity,
          true,
        );
      }

      window.removeEventListener(
        "pagehide",
        pageHide,
      );

      window.removeEventListener(
        "pageshow",
        restore,
      );

      document.removeEventListener(
        "visibilitychange",
        visibility,
      );
    };
  }, [actor]);

  return (
    <div ref={view}>
      {children}
    </div>
  );
}
