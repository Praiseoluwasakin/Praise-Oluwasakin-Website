import { useCallback, useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";

const STORAGE_KEY = "theme";

function readStored() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "dark" || v === "light" ? v : null;
  } catch {
    return null;
  }
}

function systemPrefersDark() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

/**
 * Light / dark switch.
 * Default = the device's system setting. Once the visitor picks a side it is
 * remembered in localStorage and overrides the system preference.
 * The <html data-theme> attribute is applied pre-paint by the inline script in
 * _document.js; this component only mirrors and updates it.
 */
export default function ThemeToggle({ className = "" }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(readStored() ? readStored() === "dark" : systemPrefersDark());
  }, []);

  // Track the OS setting live — but only until the visitor chooses.
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => {
      if (readStored()) return;
      setIsDark(e.matches);
      document.documentElement.removeAttribute("data-theme");
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const toggle = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      const theme = next ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", theme);
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        /* private mode: session-only toggle still works via the attribute */
      }
      return next;
    });
  }, []);

  const ease = "cubic-bezier(0.25,1,0.5,1)";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Toggle dark mode"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      className={`relative inline-flex h-9 w-9 items-center justify-center text-brand-navy transition-colors duration-300 hover:text-brand-accent ${className}`}
    >
      <Sun
        aria-hidden="true"
        className={`absolute h-[18px] w-[18px] transition-all duration-500 ${
          isDark
            ? "scale-50 -rotate-90 opacity-0"
            : "scale-100 rotate-0 opacity-100"
        }`}
        style={{ transitionTimingFunction: ease }}
      />
      <Moon
        aria-hidden="true"
        className={`absolute h-[18px] w-[18px] transition-all duration-500 ${
          isDark
            ? "scale-100 rotate-0 opacity-100"
            : "scale-50 rotate-90 opacity-0"
        }`}
        style={{ transitionTimingFunction: ease }}
      />
    </button>
  );
}
