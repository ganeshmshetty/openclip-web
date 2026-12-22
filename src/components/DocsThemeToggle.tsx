"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";

const subscribeNoop = () => () => {};

export function DocsThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const isDark = mounted && theme === "dark";

  return (
    <button
      type="button"
      className={`inline-flex items-center rounded-full border p-1 overflow-hidden *:rounded-full ${className}`}
      aria-label="Toggle Theme"
      data-theme-toggle=""
      onClick={toggleTheme}
    >
      <Sun
        aria-hidden="true"
        className={`size-6.5 p-1.5 ${
          mounted && !isDark
            ? "bg-fd-accent text-fd-accent-foreground"
            : "text-fd-muted-foreground"
        }`}
      />
      <Moon
        aria-hidden="true"
        className={`size-6.5 p-1.5 ${
          isDark ? "bg-fd-accent text-fd-accent-foreground" : "text-fd-muted-foreground"
        }`}
      />
    </button>
  );
}
