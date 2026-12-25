import { daysUntil } from "../lib/event-date";

export const clock = (at: number | string) => new Date(at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

/** The time alone for today; the day as well for anything older. */
export function dayAndClock(at: number | string): string {
  const d = new Date(at);
  const today = d.toDateString() === new Date().toDateString();
  return today ? clock(at) : `${d.toLocaleDateString("th-TH-u-ca-gregory", { day: "numeric", month: "short" })} ${clock(at)}`;
}

/** How far off an event is, in words. Empty when its date cannot be read. */
export function whenIs(dateText: string): string {
  const days = daysUntil(dateText);
  if (days === null) return "";
  if (days < 0) return "จบแล้ว";
  if (days === 0) return "วันนี้";
  if (days === 1) return "พรุ่งนี้";
  if (days < 14) return `อีก ${days} วัน`;
  if (days < 60) return `อีก ${Math.round(days / 7)} สัปดาห์`;
  return `อีก ${Math.round(days / 30)} เดือน`;
}
