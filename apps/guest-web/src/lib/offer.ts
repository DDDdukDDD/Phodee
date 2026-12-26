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
}
export const OFFER: Offer = { trialPhotos: 50, trialDays: 7, firstFree: true, firstPhotos: 300, line: "" };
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
  return {
    trialPhotos: whole(r.trialPhotos, 10, 200, now.trialPhotos),
    trialDays: whole(r.trialDays, 1, 30, now.trialDays),
    firstFree: typeof r.firstFree === "boolean" ? r.firstFree : now.firstFree,
    firstPhotos: whole(r.firstPhotos, 50, 1000, now.firstPhotos),
    line: line === "" || /^@?[a-zA-Z0-9._-]{2,30}$/.test(line) ? line : now.line,
  };
}
export const lineLink = (id: string) => `https://line.me/R/ti/p/${encodeURIComponent(id)}`;
