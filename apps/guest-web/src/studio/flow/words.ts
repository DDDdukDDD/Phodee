import { daysUntil, parseEventDate } from "../../lib/event-date";
import type { Duty, StudioEvent } from "../api";

export const DUTY: Record<Duty, { name: string; title: string; text: string; pic: string; un: string }> = {
  backdrop: { name: "Backdrop", title: "Backdrop", text: "ถ่ายแล้วรูปขึ้นเองทันที แขกเลือกเก็บเอง", pic: "backdrop_01_couple_classic", un: "รูป" },
  roam: { name: "บรรยากาศ", title: "ถ่ายบรรยากาศ", text: "ถ่ายไปเรื่อยๆ แล้วเลือกรูปที่จะปล่อย", pic: "ceremony_03_wai_garlands", un: "รูป" },
  booth: { name: "Photobooth", title: "Photobooth", text: "เลือกรูปทำการ์ด หรือให้ระบบทำให้", pic: "afterparty_01_sunglasses", un: "รูป" },
};
export const small = (n: string) => `/demo-photos/thumbs/${n}.jpg`;
export const large = (n: string) => `/demo-photos/${n}.jpg`;

/** Events made before duties existed: everything taken was for cards, or for everyone. */
export const dutiesOf = (e: StudioEvent): Duty[] => (e.duties?.length ? e.duties : e.shareAll ? ["backdrop", "booth"] : ["booth"]);
export const kindsText = (e: StudioEvent) => dutiesOf(e).map((d) => DUTY[d].name).join(" · ");

export const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
export const thai = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? `${d} ${MONTHS[m - 1]} ${y}` : "";
};
export const dayOf = (t: number) => new Date(t + 7 * 36e5).toISOString().slice(0, 10);
export const isoDate = (text: string) => {
  const t = parseEventDate(text);
  return t ? dayOf(t) : "";
};
export const whenText = (e: StudioEvent) => {
  const n = daysUntil(e.dateText);
  if (n === null) return e.dateText || "ยังไม่ใส่วันที่";
  return n === 0 ? "วันนี้" : n === 1 ? "พรุ่งนี้" : n > 0 && n < 8 ? `อีก ${n} วัน` : e.dateText;
};
/** Where the event stands: still to come, waiting to be handed over, or done. */
export type Stage = "today" | "next" | "wait" | "sent";
export function stageOf(e: StudioEvent): Stage {
  if (e.deliveredAt || e.archivedAt) return "sent";
  const n = daysUntil(e.dateText);
  return n === null || n > 0 ? "next" : n === 0 ? "today" : "wait";
}
export const num = (n: number) => n.toLocaleString("th-TH-u-nu-latn");
