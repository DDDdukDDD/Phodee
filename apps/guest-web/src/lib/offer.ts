/** What is free. The person who runs Phodee can change these on the admin page; these are the values until then. */
export interface Offer {
  /** Photos and days of a trial event. */
  trialPhotos: number;
  trialDays: number;
  /** Each account's first event may be used for real, without paying. */
  firstFree: boolean;
  firstPhotos: number;
  /** Phodee's LINE account, like "@phodee". Empty hides every mention of it. */
  line: string;
  /** Who runs Phodee and where to write, as shown on the privacy and terms pages. While either is empty neither page is open. */
  operator: string;
  email: string;
}
export const OFFER: Offer = { trialPhotos: 50, trialDays: 7, firstFree: true, firstPhotos: 300, line: "", operator: "", email: "" };
/** More photos a free event takes on its own day, so nobody is stopped in front of the guests.
 *  Far above what an event takes; it only keeps a mistake or abuse from filling the storage. */
export const DAY_EXTRA = 1000;

const whole = (v: unknown, min: number, max: number, other: number) => {
  const n = Math.round(Number(v));
  return v !== null && v !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : other;
};
export function cleanOffer(raw: unknown, now: Offer = OFFER): Offer {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Offer, unknown>>;
  const line = typeof r.line === "string" ? r.line.trim() : now.line;
  const operator = typeof r.operator === "string" ? r.operator.replace(/\s+/g, " ").trim().slice(0, 100) : now.operator;
  const email = typeof r.email === "string" ? r.email.trim() : now.email;
  return {
    trialPhotos: whole(r.trialPhotos, 10, 200, now.trialPhotos),
    trialDays: whole(r.trialDays, 1, 30, now.trialDays),
    firstFree: typeof r.firstFree === "boolean" ? r.firstFree : now.firstFree,
    firstPhotos: whole(r.firstPhotos, 50, 1000, now.firstPhotos),
    line: line === "" || /^@?[a-zA-Z0-9._-]{2,30}$/.test(line) ? line : now.line,
    operator,
    email: email === "" || (email.length <= 100 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) ? email : now.email,
  };
}
export const lineLink = (id: string) => `https://line.me/R/ti/p/${encodeURIComponent(id)}`;
/** Drafts show on this computer (npm run dev) before the name and email are in. */
export const legalReady = (o: Offer) => Boolean(import.meta.env?.DEV || (o.operator && o.email));
/** The day the current wording of the privacy and terms pages took effect. */
export const LEGAL_DATE = "26 ธันวาคม 2026";
