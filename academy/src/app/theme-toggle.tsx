"use client";

// Theme selection mirrors the Agentic app: auto | light | dark, where auto
// follows prefers-color-scheme and dark applies a .dark-theme class on <html>.
import { useEffect, useState } from "react";

type Mode = "auto" | "light" | "dark";
const ORDER: Mode[] = ["auto", "light", "dark"];
const ICONS: Record<Mode, string> = { auto: "◐", light: "☀", dark: "☾" };
const LABELS: Record<Mode, string> = { auto: "Auto", light: "Light", dark: "Dark" };

function apply(mode: Mode) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = mode === "dark" || (mode === "auto" && prefersDark);
  document.documentElement.classList.toggle("dark-theme", dark);
}

export function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("auto");

  useEffect(() => {
    const saved = (localStorage.getItem("theme") as Mode) || "auto";
    // Deferred: initial render must match the server for hydration.
    queueMicrotask(() => setMode(saved));
    apply(saved);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply((localStorage.getItem("theme") as Mode) || "auto");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function cycle() {
    const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
    setMode(next);
    localStorage.setItem("theme", next);
    apply(next);
  }

  return (
    <button
      onClick={cycle}
      title={`Theme: ${LABELS[mode]} (click to change)`}
      className="flex h-[34px] w-[34px] items-center justify-center rounded-full border border-line-strong bg-card text-ink transition-colors hover:bg-hoverbg"
    >
      <span aria-hidden>{ICONS[mode]}</span>
      <span className="sr-only">Theme: {LABELS[mode]}</span>
    </button>
  );
}
