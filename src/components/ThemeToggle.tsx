"use client";

import { Moon, Sun } from "lucide-react";

/**
 * Light / dark mode switch. The choice is saved in a cookie so the server renders it.
 * The icon is picked by CSS (`dark:` variant), so it is right from the first paint.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    document.cookie = `theme=${next ? "dark" : "light"};path=/;max-age=31536000;samesite=lax`;
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle dark mode"
      title="Light / dark mode"
      className={`grid h-10 w-10 place-items-center rounded-lg text-brand hover:bg-brand-light ${className}`}
    >
      <Moon className="h-5 w-5 dark:hidden" aria-hidden />
      <Sun className="hidden h-5 w-5 dark:block" aria-hidden />
    </button>
  );
}
