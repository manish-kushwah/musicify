"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "color-scheme";

function getSystemIsDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getCurrentIsDark(): boolean {
  if (typeof document === "undefined") return false;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = meta?.getAttribute("content");
  if (content === "dark") return true;
  if (content === "light") return false;
  return getSystemIsDark();
}

function applyMetaScheme(value: "light" | "dark" | "light dark"): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", value);
  }
}

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const syncState = () => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "light" || stored === "dark") {
          applyMetaScheme(stored);
          setIsDark(stored === "dark");
          return;
        }
      } catch {
        // Ignore storage errors
      }
      applyMetaScheme("light dark");
      setIsDark(getSystemIsDark());
    };

    syncState();

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      setIsDark(getCurrentIsDark());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        syncState();
      }
    };

    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const handleToggle = () => {
    const currentlyDark = getCurrentIsDark();
    const target = currentlyDark ? "light" : "dark";
    const systemPref = getSystemIsDark() ? "dark" : "light";

    try {
      if (target !== systemPref) {
        window.localStorage.setItem(STORAGE_KEY, target);
        applyMetaScheme(target);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
        applyMetaScheme("light dark");
      }
    } catch {
      applyMetaScheme(target);
    }

    setIsDark(target === "dark");
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark theme"
      onClick={handleToggle}
      className="soft-input relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition hover:bg-[var(--surface-hover)]"
    >
      <span
        aria-hidden="true"
        className={`flex h-6 w-6 items-center justify-center rounded-full shadow-sm transition-transform duration-200 ${
          isDark
            ? "translate-x-6 bg-[#2B324B] text-[#FAB005]"
            : "translate-x-0 bg-[#FF9900] text-white"
        }`}
      >
        {isDark ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5"
          >
            <path d="M17.293 13.293A8 8 0 0 1 6.707 2.707a8.001 8.001 0 1 0 10.586 10.586Z" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5"
          >
            <path
              fillRule="evenodd"
              d="M10 2a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1Zm4 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-.464 4.95.707.707a1 1 0 0 0 1.414-1.414l-.707-.707a1 1 0 0 0-1.414 1.414Zm2.12-10.607a1 1 0 0 1 0 1.414l-.706.707a1 1 0 1 1-1.414-1.414l.707-.707a1 1 0 0 1 1.414 0ZM17 11a1 1 0 1 0 0-2h-1a1 1 0 1 0 0 2h1Zm-7 4a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0v-1a1 1 0 0 1 1-1ZM5.05 6.464A1 1 0 1 0 6.465 5.05l-.708-.707a1 1 0 0 0-1.414 1.414l.707.707Zm1.414 8.486-.707.707a1 1 0 0 1-1.414-1.414l.707-.707a1 1 0 0 1 1.414 1.414ZM4 11a1 1 0 1 0 0-2H3a1 1 0 0 0 0 2h1Z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </span>
    </button>
  );
}
