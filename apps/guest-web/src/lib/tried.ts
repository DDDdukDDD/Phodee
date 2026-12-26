import { isColour } from "./papers";

/** What a visitor typed on the home page, so it does not have to be typed again after signing up. */
export type TriedKind = "wedding" | "grad" | "corp" | "party";
export interface Tried {
  name: string;
  kind: TriedKind;
  templateId: string;
  /** Background colour; empty keeps the frame's own. */
  paper: string;
}

const KEY = "phodee_tried";
const EVENT_KIND = { wedding: "wedding", grad: "school", corp: "company", party: "party" } as const;

export function saveTried(t: Tried) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(t));
  } catch {}
}

/** The name, kind and look for the first event, or null when nothing was tried in this tab. */
export function readTried() {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY) || "null") as Partial<Tried> | null;
    if (!t || !t.kind || !Object.hasOwn(EVENT_KIND, t.kind)) return null;
    return {
      eventName: typeof t.name === "string" ? t.name.slice(0, 24) : "",
      kind: EVENT_KIND[t.kind],
      templateId: typeof t.templateId === "string" ? t.templateId : "",
      paper: isColour(t.paper) ? t.paper : "",
    };
  } catch {
    return null;
  }
}

export function forgetTried() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
