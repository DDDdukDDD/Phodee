import { firstLetter } from "../../lib/marks";
import QRCode from "qrcode";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** A dialog in the Studio's own look. Escape and a press outside close it. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      {children}
    </dialog>
  );
}

export function Qr({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let gone = false;
    void QRCode.toDataURL(text, { width: 640, margin: 2, color: { dark: "#0B1B2B", light: "#FFFFFF" } }).then((u) => !gone && setSrc(u));
    return () => {
      gone = true;
    };
  }, [text]);
  return <div className="qr">{src ? <img src={src} alt={label} /> : <span className="qr0" />}</div>;
}

export const Chevron = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);
export const CameraIcon = () => (
  <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></svg>
);

/** The first letter that can stand for a name: Thai vowels written before the consonant are skipped. */
export const Letter = ({ name }: { name: string }) => <span>{firstLetter(name) || "P"}</span>;

export const lineShare = (text: string) => `https://line.me/R/msg/text/?${encodeURIComponent(text)}`;
export const copyText = (text: string, say: (m: string) => void) =>
  navigator.clipboard.writeText(text).then(
    () => say("คัดลอกลิงก์แล้ว"),
    () => say(text)
  );

/** Asked every few seconds while the page is in front. */
export function usePoll(job: () => void, ms: number, key: unknown) {
  const now = useRef(job);
  now.current = job;
  useEffect(() => {
    now.current();
    const t = window.setInterval(() => document.visibilityState === "visible" && now.current(), ms);
    return () => window.clearInterval(t);
  }, [ms, key]);
}
