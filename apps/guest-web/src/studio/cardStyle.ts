import type { SlotAdjustment } from "../../../../packages/shared/src/crop";
import { DEFAULT_CLOUD_LAB, type CloudPhotoFilter, type CloudPhotoLab } from "../lib/canvasComposer";
import { isColour } from "../lib/papers";
import { getCloudTemplate } from "../lib/templates";
import type { StudioEvent } from "./api";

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
  lab: CloudPhotoLab;
  words: Words;
}

const PLAIN_STYLE = { paper: "", fit: "cover", crops: {}, tone: "original", lab: DEFAULT_CLOUD_LAB } as const satisfies Partial<CardStyle>;

/**
 * How the next guest's card looks. Kept in this browser per event, so a reload or signing in again does not
 * send the team back to the event's default. `base` and `said` are the event's own frame and words when this
 * was saved: if the owner has since changed either, the owner's wins.
 */
type Saved = Omit<CardStyle, "crops"> & { base: string; said: string };
const lookKey = (eventId: string) => `189_card_${eventId}`;
export const ownWords = (e: StudioEvent): Words => ({ title: e.title || e.name, subtitle: e.subtitle || e.dateText, footer: e.footerText });
export const ownStyle = (e: StudioEvent): CardStyle => ({ ...PLAIN_STYLE, templateId: getCloudTemplate(e.templateId).id, words: ownWords(e) });

export function savedStyle(event: StudioEvent): CardStyle {
  const own = ownStyle(event);
  try {
    const was = JSON.parse(localStorage.getItem(lookKey(event.id)) || "null") as Partial<Saved> | null;
    if (!was) return own;
    const words = was.said === JSON.stringify(own.words) && was.words ? { ...own.words, ...was.words } : own.words;
    if (was.base !== event.templateId) return { ...own, words };
    return {
      templateId: was.templateId && getCloudTemplate(was.templateId).id === was.templateId ? was.templateId : own.templateId,
      paper: isColour(was.paper) ? was.paper : "",
      fit: was.fit === "contain" ? "contain" : "cover",
      crops: {},
      tone: typeof was.tone === "string" ? was.tone : "original",
      lab: { ...DEFAULT_CLOUD_LAB, ...(was.lab && typeof was.lab === "object" ? was.lab : {}) },
      words,
    };
  } catch {
    return own;
  }
}

export function keepStyle(event: StudioEvent, { crops: _, ...style }: CardStyle) {
  try {
    const saved: Saved = { ...style, base: event.templateId, said: JSON.stringify(ownWords(event)) };
    localStorage.setItem(lookKey(event.id), JSON.stringify(saved));
  } catch {}
}
