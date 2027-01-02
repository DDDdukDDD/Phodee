import type { EventKind } from "../studio/api";

/** Covers that come with Phodee. None shows a person: guests must never find strangers on their own event. */
export const COVERS = [
  ["flowers", "ดอกไม้"],
  ["arch", "ซุ้มดอกไม้"],
  ["rings", "แหวน"],
  ["lights", "แสงไฟ"],
  ["gold", "ประกายทอง"],
  ["blue", "คลื่นสีน้ำเงิน"],
  ["caps", "หมวกบัณฑิต"],
  ["balloons", "ลูกโป่ง"],
] as const;
export type CoverId = (typeof COVERS)[number][0];

const OF: Record<EventKind, CoverId> = { wedding: "flowers", company: "blue", school: "caps", party: "balloons", restaurant: "lights", other: "lights" };
export const coverFor = (kind?: string | null): CoverId => OF[kind as EventKind] || "lights";
export const coverPic = (id: CoverId, small = false) => `/covers/${id}${small ? "-s" : ""}.webp`;
/** What stands on an event that has neither a cover nor a photo yet. The first photo takes its place by itself. */
export const standIn = (kind?: string | null, small = false) => coverPic(coverFor(kind), small);
