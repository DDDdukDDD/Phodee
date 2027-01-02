import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { CoverText } from "./studio/api";

export const FONTS = { plain: "f-sans", hand: "f-script", grand: "f-display", classic: "f-serif", cute: "f-mali" } as const;
export const COVER: CoverText = { words: "", font: "hand", color: "#ffffff", size: 1, x: 50, y: 80, shift: 35 };

/** The big line and the small one under it. */
export const linesOf = (words: string): [string, string] => {
  const at = words.indexOf("\n");
  return at < 0 ? [words, ""] : [words.slice(0, at), words.slice(at + 1).replace(/\n/g, " ")];
};

/** Puts the words where they were dropped, inside the edges, with a shade behind them so they can be read on any picture. */
export function place(box: HTMLElement, look: CoverText) {
  const words = box.querySelector<HTMLElement>(".ct2");
  if (!words) return;
  const W = box.clientWidth;
  const H = box.clientHeight;
  if (!W || !H) return;
  const n = parseInt(look.color.slice(1), 16);
  const dark = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) < 120;
  box.style.setProperty("--ink2", look.color);
  box.classList.toggle("dk", dark);
  let k = look.size;
  box.style.setProperty("--k", String(k));
  while (k > 0.35 && (words.offsetHeight > H - 10 || words.scrollWidth > words.clientWidth + 1)) {
    k -= 0.05;
    box.style.setProperty("--k", String(k));
  }
  const w = words.offsetWidth / 2;
  const h = words.offsetHeight / 2;
  const x = Math.min(W - w - 4, Math.max(w + 4, (look.x / 100) * W));
  const y = Math.min(H - h - 4, Math.max(h + 4, (look.y / 100) * H));
  words.style.left = `${x}px`;
  words.style.top = `${y}px`;
  const at = (y / H) * 100;
  const shade = dark ? "rgba(255,255,255,.62)" : "rgba(6,10,15,.64)";
  const none = dark ? "rgba(255,255,255,0)" : "rgba(6,10,15,0)";
  box.style.setProperty("--sh", `linear-gradient(${at < 40 ? `${shade} 0%` : `${none} ${at - 48}%`},${shade} ${at}%,${at > 60 ? `${shade} 100%` : `${none} ${at + 48}%`})`);
}

export function Cover({ src, look, children, className = "" }: { src?: string | null; look: CoverText; children?: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const put = () => place(el, look);
    put();
    // The words are measured again once their letters have arrived, and when the page changes shape.
    void document.fonts?.ready.then(put);
    const seen = new ResizeObserver(put);
    seen.observe(el);
    return () => seen.disconnect();
  });
  const [big, small] = linesOf(look.words);
  return (
    <div ref={box} className={`cvr free ${FONTS[look.font]} ${src ? "" : "flat"} ${className}`}>
      {src && <img src={src} alt="" style={{ objectPosition: `50% ${look.shift}%` }} />}
      {children ?? (
        <div className="ct2">
          {big && <p className="t1">{big}</p>}
          {small && <p className="t2">{small}</p>}
        </div>
      )}
    </div>
  );
}
