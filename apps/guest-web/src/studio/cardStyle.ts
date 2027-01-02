import { useEffect, useRef } from "react";
import type { SlotAdjustment } from "../../../../packages/shared/src/crop";
import { DEFAULT_CLOUD_LAB, type CloudPhotoFilter, type CloudPhotoLab } from "../lib/canvasComposer";
import { cleanEdit, colourOf, type Edit, isPlain } from "../lib/develop";
import { isColour } from "../lib/papers";
import { getCloudTemplate } from "../lib/templates";
import { cardTitle } from "../lib/unnamed";
import { api, type StudioEvent } from "./api";
import { isSample } from "./Samples";

export interface Words {
  title: string;
  subtitle: string;
  footer: string;
}
/** Everything about how a card looks, apart from which photos are on it. */
export interface CardStyle {
  templateId: string;
  /** Background colour; empty keeps the frame's own. */
  paper: string;
  fit: "cover" | "contain";
  /** Which part of each photo shows, by photo. */
  crops: Record<string, SlotAdjustment>;
  tone: CloudPhotoFilter;
  /** Skin and soft light. Its colour numbers are from before `fine`, and are turned into it when read. */
  lab: CloudPhotoLab;
  /** Set by hand on top of the tone, for every photo of the card. The tone itself stays in `tone`. */
  fine: Edit | null;
  words: Words;
}

const PLAIN_STYLE = { paper: "", fit: "cover", crops: {}, tone: "original", lab: DEFAULT_CLOUD_LAB, fine: null } as const satisfies Partial<CardStyle>;

/**
 * How the next card looks. Kept with the event, so every device of the team makes the same card, and in this browser
 * too, so a reload or a lost connection forgets nothing. `base` and `said` are the event's own frame and words when
 * this was saved: if the owner has since changed either, the owner's wins.
 */
type Saved = Omit<CardStyle, "crops"> & { base: string; said: string };
/** `at`: the event's version this one started from. `unsent`: changed here, and not with the event yet. */
type Local = Partial<Saved> & { at?: number; unsent?: boolean };

const lookKey = (eventId: string) => `189_card_${eventId}`;
export const ownWords = (e: StudioEvent): Words => ({ title: cardTitle(e.name, e.title), subtitle: e.subtitle || e.dateText, footer: e.footerText });
export const ownStyle = (e: StudioEvent): CardStyle => ({ ...PLAIN_STYLE, templateId: getCloudTemplate(e.templateId).id, words: ownWords(e) });

function readLocal(eventId: string): Local | null {
  try {
    const was = JSON.parse(localStorage.getItem(lookKey(eventId)) || "null");
    return was && typeof was === "object" ? was : null;
  } catch {
    return null;
  }
}
function writeLocal(eventId: string, local: Local) {
  try {
    localStorage.setItem(lookKey(eventId), JSON.stringify(local));
  } catch {}
}

/** Nothing at all is kept as nothing, so an untouched card stays untouched. */
export function tidyFine(raw: unknown): Edit | null {
  const e = { ...colourOf(cleanEdit(raw)), tone: "original" };
  return isPlain(e) ? null : e;
}
function readFine(was: Partial<Saved>, lab: CloudPhotoLab): Edit | null {
  if (was.fine) return tidyFine(was.fine);
  return tidyFine({ exposure: Math.log2(Math.max(0.1, 1 + lab.brightness / 100)) * 2.2, contrast: lab.contrast * 2.5, temp: lab.warmth * 1.6, saturation: lab.saturation });
}

function toStyle(event: StudioEvent, was: Partial<Saved> | null): CardStyle {
  const own = ownStyle(event);
  if (!was) return own;
  const words = was.said === JSON.stringify(own.words) && was.words ? { ...own.words, ...was.words } : own.words;
  if (was.base !== event.templateId) return { ...own, words };
  const lab = { ...DEFAULT_CLOUD_LAB, ...(was.lab && typeof was.lab === "object" ? was.lab : {}) };
  return {
    templateId: was.templateId && getCloudTemplate(was.templateId).id === was.templateId ? was.templateId : own.templateId,
    paper: isColour(was.paper) ? was.paper : "",
    fit: was.fit === "contain" ? "contain" : "cover",
    crops: {},
    tone: typeof was.tone === "string" ? was.tone : "original",
    lab: { ...DEFAULT_CLOUD_LAB, softGlow: lab.softGlow, skin: lab.skin },
    fine: readFine(was, lab),
    words,
  };
}

/** The event's own copy when it is newer than what this browser started from; else this browser's. */
export function newest(event: Pick<StudioEvent, "cardStyle">, local: Local | null): Local | null {
  const kept = event.cardStyle;
  return kept && kept.at > (local?.at || 0) ? (kept as Local) : local;
}
export const savedStyle = (event: StudioEvent): CardStyle => toStyle(event, newest(event, readLocal(event.id)));

const alike = (a: CardStyle, b: CardStyle) => {
  const flat = ({ templateId, paper, fit, tone, lab, fine, words: w }: CardStyle) =>
    JSON.stringify([templateId, paper, fit, tone, Object.entries(lab).sort(([x], [y]) => (x < y ? -1 : 1)), fine && Object.entries(fine).sort(([x], [y]) => (x < y ? -1 : 1)), w.title, w.subtitle, w.footer]);
  return flat(a) === flat(b);
};

/** Remembers the look in this browser. Says whether the event still has to hear of it. */
export function keepStyle(event: StudioEvent, style: CardStyle): boolean {
  const was = newest(event, readLocal(event.id));
  // Looks chosen before they were kept with the event are passed on the first time they are seen.
  const unsent = Boolean(was?.unsent) || !alike(toStyle(event, was), style) || (!was?.at && !alike(ownStyle(event), style));
  const { crops: _, ...rest } = style;
  writeLocal(event.id, { ...rest, base: event.templateId, said: JSON.stringify(ownWords(event)), at: was?.at || 0, unsent });
  return unsent;
}

async function sendStyle(eventId: string): Promise<boolean> {
  const local = readLocal(eventId);
  if (!local?.unsent) return true;
  const { at: _, unsent: __, ...body } = local;
  const { at } = await api<{ at: number }>(`/events/${eventId}/style`, "POST", body);
  const { at: ___, unsent: ____, ...now } = readLocal(eventId) || {};
  // Changed again while it was on its way: that change still has to go.
  const unsent = JSON.stringify(now) !== JSON.stringify(body);
  writeLocal(eventId, { ...now, at, unsent });
  return !unsent;
}

/** Sends the look to the event shortly after a change, and takes in what another device chose. */
export function useSharedStyle(event: StudioEvent, style: CardStyle, adopt: (part: Partial<CardStyle>) => void) {
  const timer = useRef(0);
  const later = useRef((_ms: number) => {});
  later.current = (ms) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () =>
        void sendStyle(event.id).then(
          (done) => done || later.current(800),
          () => later.current(10_000)
        ),
      ms
    );
  };

  const kept = event.cardStyle;
  useEffect(() => {
    const local = readLocal(event.id);
    // A change made here that is still on its way is the latest, and replaces the other one.
    if (!kept || kept.at <= (local?.at || 0) || local?.unsent) return;
    const { crops: _, ...part } = toStyle(event, kept as Local);
    writeLocal(event.id, kept as Local);
    adopt(part);
  }, [kept?.at]);

  const said = JSON.stringify(ownWords(event));
  const { crops: _, ...look } = style;
  const first = useRef(true);
  useEffect(() => {
    if (!isSample(event.id) && keepStyle(event, style)) later.current(first.current ? 0 : 800);
    first.current = false;
  }, [event.id, event.templateId, said, JSON.stringify(look)]);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      later.current = () => {};
      if (isSample(event.id)) return;
      void sendStyle(event.id).catch(() => {});
    },
    [event.id]
  );
}
