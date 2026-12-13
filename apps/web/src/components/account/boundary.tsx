"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { authRequest, tabId } from "@/lib/auth-client";
import { account, type Account } from "@/lib/contracts";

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
    let sequence = 0;
    const expire = () => {
      if (!live) return;
      if (node) node.hidden = true;
      location.replace("/admin/login?expired=1");
    };
    const hide = () => {
      sequence++;
      if (node) node.hidden = true;
    };
    const check = async () => {
      hide();
      if (document.hidden) return;
      const attempt = sequence;
      try {
        const current = await authRequest("me", account);
        if (!live || attempt !== sequence) return;
        if (
          current.id !== actor.id ||
          current.permissions.join() !== actor.permissions.join() ||
          current.roles.join() !== actor.roles.join()
        )
          expire();
        else if (node) node.hidden = false;
      } catch {
        if (attempt === sequence) expire();
      }
    };
    const channel = new BroadcastChannel("openmed-auth");
    channel.onmessage = (event) => {
      if (event.data !== tabId()) expire();
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      channel.close();
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [actor]);
  return <div ref={view}>{children}</div>;
}
