export interface EventLook {
  eventId?: string;
  title?: string;
  dateText?: string;
  studioCredit?: string;
  themeAccent?: string;
  logoUrl?: string | null;
  pdpaEnabled?: boolean;
  expiresAt?: string | null;
  /** "trial" while the studio is still trying Phodee on this event. */
  plan?: string;
  /** Where guests book the studio, shown on Brand events. */
  bookingUrl?: string;
}

/** Brand and the pack, and the company plan that is no longer sold: the guests' pages belong to the studio alone. */
export const isBrand = (plan?: string) => ["brand", "pack", "company"].includes(plan || "");

/** The studio's booking button for guests. */
export const bookingLink = (look?: EventLook | null) => {
  const url = (look?.bookingUrl || "").trim();
  if (!url || !isBrand(look?.plan)) return "";
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
};

export const isPast = (iso?: string | null) => Boolean(iso) && new Date(iso!).getTime() < Date.now();

export const thaiDate = (iso: string) =>
  new Date(iso).toLocaleDateString("th-TH-u-ca-gregory", { day: "numeric", month: "long", year: "numeric" });

const BLUE = "#0c4369";
/** The gold every event used to start with. Nobody picked it, so it counts as no choice and shows Phodee blue. */
const OLD_START = "#9e7c44";
/** The colour chosen for the event, or Phodee blue. */
export const eventColour = (hex?: string | null) => {
  const c = (hex || "").toLowerCase();
  return /^#[0-9a-f]{6}$/.test(c) && c !== OLD_START ? c : BLUE;
};

const WHITE = [255, 255, 255];
export const mix = (hex: string, other: number[], share: number) =>
  "#" +
  [1, 3, 5]
    .map((i, c) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - share) + other[c] * share))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");

/** 0 is black and 1 is white, as eyes see it. */
const light = (hex: string) =>
  [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return sum + w * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);

/** Guest pages take their paper, button and highlight from the colour chosen for the event. */
export const accentStyle = (chosen?: string) => {
  const hex = eventColour(chosen);
  // White words need 4.5:1 on the button. A pale colour keeps its button and gets dark words instead.
  const pale = light(hex) > 0.18;
  return {
    // Links and lines must stay readable on the pale paper too.
    "--acc": pale ? mix(hex, [0, 0, 0], 0.55) : hex,
    "--btn": hex,
    "--btn-ink": pale ? "#0b1b2b" : "#fff",
    "--bg": mix(hex, WHITE, 0.95),
    "--wall": mix(hex, WHITE, 0.87),
    "--line": mix(hex, WHITE, 0.65),
  } as React.CSSProperties;
};

/** Which couple a photo belongs to. "closed" means its keeping period is over. */
export async function loadPhotoLook(r2: string, uuid: string): Promise<EventLook | "closed" | null> {
  try {
    const res = await fetch(`/api/public/photo/${encodeURIComponent(uuid)}`);
    if (res.status === 410) return "closed";
    const data = res.ok ? await res.json() : null;
    if (data?.known) return data;
  } catch {}
  // Photos uploaded by the on-site laptop are described by a file beside the photo.
  try {
    const res = await fetch(`${r2}/meta/${encodeURIComponent(uuid)}.json`);
    const data: EventLook | null = res.ok ? await res.json() : null;
    return isPast(data?.expiresAt) ? "closed" : data;
  } catch {
    return null;
  }
}
