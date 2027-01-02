import { useEffect, useState } from "react";

export type Ground = "dark" | "light";
export type Accent = "" | "blue" | "green" | "wine";
const KEY = "phodee_studio_look";

/** White with blue, so coming in from the website feels like the same place. */
const START: { bg: Ground; btn: Accent } = { bg: "light", btn: "blue" };

/**
 * Dark with yellow was the first look, and was written down on every device whether or not anybody chose it.
 * Without the mark of a newer save it therefore counts as no choice; every other pair was picked by hand.
 */
export function readLook(saved: string | null): { bg: Ground; btn: Accent } {
  try {
    const v = JSON.parse(saved || "null");
    if (!v || typeof v !== "object") return START;
    const look = { bg: v.bg === "light" ? "light" : "dark", btn: ["blue", "green", "wine"].includes(v.btn) ? v.btn : "" } as typeof START;
    return !v.v && look.bg === "dark" && !look.btn ? START : look;
  } catch {
    return START;
  }
}

/** Tried on the home page: kept for the Studio, unless this device already has colours of its own. */
export function tryLook(bg: Ground) {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && !JSON.parse(saved).tried) return;
    localStorage.setItem(KEY, JSON.stringify({ bg, btn: bg === "light" ? START.btn : "", v: 2, tried: true }));
  } catch {}
}

/** The Studio's colours on this device: white with blue unless chosen otherwise. Guest pages never change with it. */
export function useStudioLook() {
  const [look, set] = useState<{ bg: Ground; btn: Accent }>(() => {
    try {
      return readLook(localStorage.getItem(KEY));
    } catch {
      return START;
    }
  });
  useEffect(() => {
    // The older screens inside the Studio (cards, packages) take light or dark from here.
    const root = document.documentElement;
    root.dataset.color = "phodee";
    root.dataset.theme = look.bg;
    root.dataset.press = look.btn;
    root.classList.toggle("dark", look.bg === "dark");
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...look, v: 2 }));
    } catch {}
  }, [look]);
  return [look, set] as const;
}
