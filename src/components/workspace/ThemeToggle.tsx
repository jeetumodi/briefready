"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  applyThemePreference,
  readStoredTheme,
  writeStoredTheme,
  type ThemePreference,
} from "@/lib/theme";

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}> = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

const themeListeners = new Set<() => void>();

function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", listener);
  }
  return () => {
    themeListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", listener);
    }
  };
}

function getThemeSnapshot(): ThemePreference {
  return readStoredTheme();
}

export function ThemeToggle() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => "system" as ThemePreference,
  );

  useEffect(() => {
    applyThemePreference(preference);
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleOsChange = () => {
      if (readStoredTheme() === "system") {
        applyThemePreference("system");
      }
    };
    mediaQuery.addEventListener("change", handleOsChange);
    return () => {
      mediaQuery.removeEventListener("change", handleOsChange);
    };
  }, [preference]);

  function handleSelectTheme(next: ThemePreference) {
    writeStoredTheme(next);
    applyThemePreference(next);
    themeListeners.forEach((listener) => listener());
  }

  return (
    <div
      role="group"
      aria-label="Theme"
      className="inline-flex items-center rounded border border-line bg-subtle p-0.5"
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => handleSelectTheme(value)}
            className={`inline-flex min-h-[28px] items-center gap-1 rounded-xs px-2 py-1 text-xs font-medium ${
              active
                ? "border border-line bg-surface text-ink"
                : "border border-transparent text-ink-2 hover:text-ink"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
