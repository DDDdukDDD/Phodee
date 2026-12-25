import type { Tab } from "./Frame";

const TAB = "phodee_tab";
export const EVENT = "189_event";

/** Which screen this browser tab is on, so a reload in the middle of an event comes back to it. */
export function readTab(): Tab {
  try {
    return (sessionStorage.getItem(TAB) as Tab) || "home";
  } catch {
    return "home";
  }
}
export function saveTab(tab: Tab) {
  try {
    sessionStorage.setItem(TAB, tab);
  } catch {}
}

/** Makes the Studio open on this screen and event next. */
export function openAt(tab: Tab, eventId: string) {
  saveTab(tab);
  try {
    localStorage.setItem(EVENT, eventId);
  } catch {}
}
