import { useEffect, useState } from "react";

export type Ground = "dark" | "light";
export type Accent = "" | "blue" | "green" | "wine";
const KEY = "phodee_studio_look";

/** The Studio's colours on this device: dark unless chosen otherwise. Guest pages never change with it. */
export function useStudioLook() {
  const [look, set] = useState<{ bg: Ground; btn: Accent }>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "{}");
      return { bg: v.bg === "light" ? "light" : "dark", btn: ["blue", "green", "wine"].includes(v.btn) ? v.btn : "" };
    } catch {
      return { bg: "dark", btn: "" };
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
      localStorage.setItem(KEY, JSON.stringify(look));
    } catch {}
  }, [look]);
  return [look, set] as const;
}
