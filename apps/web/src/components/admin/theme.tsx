"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { Button } from "@/components/ui/button";
import styles from "./shell.module.scss";

const options = { light: Sun, dark: Moon, system: Monitor };
type Preference = keyof typeof options;
const key = "openmed.admin.appearance";

function parse(value: string | null): Preference {
  return value === "light" || value === "dark" ? value : "system";
}

const Appearance = createContext<{
  preference: Preference;
  resolved: "light" | "dark";
  select: (value: string) => void;
} | null>(null);

export function AdminTheme({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<Preference>("system");
  const [dark, setDark] = useState(false);

  useLayoutEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setDark(query.matches);
    function read() {
      try {
        setPreference(parse(localStorage.getItem(key)));
      } catch {
        setPreference("system");
      }
    }
    function sync(event: StorageEvent) {
      if (!event.key || event.key === key) read();
    }
    read();
    update();
    query.addEventListener("change", update);
    window.addEventListener("storage", sync);
    return () => {
      query.removeEventListener("change", update);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function select(value: string) {
    const next = parse(value);
    setPreference(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // Storage may be blocked. Keep the current tab usable.
    }
  }

  const system = dark ? "dark" : "light";
  const resolved = preference === "system" ? system : preference;
  return (
    <Appearance.Provider value={{ preference, resolved, select }}>
      <div data-admin="" data-appearance={preference}>
        {children}
      </div>
    </Appearance.Provider>
  );
}

export function ThemeSwitcher() {
  const theme = useContext(Appearance);
  if (!theme) throw new Error("Missing admin appearance provider");
  const Icon = options[theme.preference];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          aria-label="Appearance"
          title={theme.preference + " · " + theme.resolved}
        >
          <Icon size={19} />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          className={styles.options}
          sideOffset={8}
        >
          <DropdownMenu.RadioGroup
            value={theme.preference}
            onValueChange={theme.select}
          >
            {Object.entries(options).map(([value, SymbolIcon]) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 capitalize"
              >
                <SymbolIcon size={18} />
                {value}
                <span className="ml-auto w-5">
                  <DropdownMenu.ItemIndicator>
                    <Check size={17} />
                  </DropdownMenu.ItemIndicator>
                </span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
