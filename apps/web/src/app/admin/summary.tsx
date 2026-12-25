"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { z } from "zod";
import { contentRequest } from "@/lib/auth-client";

const payload = z.object({
  metrics: z.record(z.string(), z.int().nonnegative()),
  updatedAt: z.string(),
});

type Result = z.infer<typeof payload>;

const Summary = createContext<Result | null | undefined>(undefined);

export function refresh() {
  window.dispatchEvent(new Event("content-change"));
}

export function SummaryProvider({
  children,
  enabled,
}: {
  children: ReactNode;
  enabled: boolean;
}) {
  const [data, setData] = useState<Result | null>();

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    let running = false;
    let queued = false;

    async function load() {
      if (running) {
        queued = true;
        return;
      }

      running = true;

      try {
        const result = payload.parse(
          (await contentRequest("dashboard/summary")).data,
        );

        if (active) setData(result);
      } catch {
        if (active) setData(null);
      } finally {
        running = false;

        if (active && queued) {
          queued = false;
          void load();
        }
      }
    }

    queueMicrotask(() => {
      if (active) void load();
    });

    window.addEventListener("focus", load);
    window.addEventListener("content-change", load);

    return () => {
      active = false;

      window.removeEventListener("focus", load);
      window.removeEventListener("content-change", load);
    };
  }, [enabled]);

  return (
    <Summary.Provider value={enabled ? data : undefined}>
      {children}
    </Summary.Provider>
  );
}

export function useSummary() {
  return useContext(Summary);
}

const metricKeys: Record<string, string> = {
  Pages: "pages",
  Services: "services",
  Technologies: "technologies",
  "Market Access": "programs",
  Blog: "posts",
  "Case Studies": "caseStudies",
  Academy: "trainingPrograms",
};

export function Count({ label }: { label: string }) {
  const result = useSummary();
  const key = metricKeys[label];

  if (!key) return null;

  const value = result?.metrics[key];

  return (
    <span className="ml-auto text-xs tabular-nums">
      {value ?? (result === null ? "Error" : result ? "—" : "...")}
    </span>
  );
}