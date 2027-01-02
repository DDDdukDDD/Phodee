import { useCallback, useRef, useState } from "react";
import { api, type Duty, type StudioEvent } from "../api";
import { usePoll } from "./parts";

export interface Work {
  counts: { duty: string; person: string; state: "wait" | "out" | "hidden"; n: number; last: string }[];
  people: { id: string; name: string; duty: Duty; left: boolean; photos: number; lastAt: string | null }[];
  practice: { camera?: string; net?: string; scan?: string; speed?: number; reach?: number };
  at: string;
}

/** Counts, team and practice of the event in front. Null until the first answer. */
export function useWork(eventId: string | undefined) {
  const [held, setHeld] = useState<{ id: string; work: Work } | null>(null);
  const now = useRef(eventId);
  now.current = eventId;
  const refresh = useCallback(async () => {
    if (!eventId) return;
    try {
      const work = await api<Work>(`/events/${eventId}/work`);
      if (now.current === eventId) setHeld({ id: eventId, work });
    } catch {
      // The numbers on screen stay; the next round tries again.
    }
  }, [eventId]);
  usePoll(() => void refresh(), 15_000, eventId);
  return { work: held && held.id === eventId ? held.work : null, refresh };
}

/** Photos before duties existed have none; they count for whichever page shows them. */
export function count(work: Work | null, want: { duty?: Duty | "device"; state?: string; by?: string; legacy?: boolean } = {}) {
  return (work?.counts || [])
    .filter((c) => (want.legacy || !want.duty || c.duty === want.duty) && (!want.state || want.legacy || c.state === want.state) && (want.by === undefined || c.person === want.by))
    .reduce((n, c) => n + c.n, 0);
}
export const isLegacy = (e: StudioEvent) => !e.duties?.length;
/** Cards wait for somebody to make them, so only photos that go to the guests by themselves are timed. */
export const isTimed = (e: StudioEvent) => Boolean(e.duties?.some((d) => d !== "booth"));
/** The practice run is complete: a photo, the line, a guest's phone, and the time in between. */
export const practised = (e: StudioEvent, work: Work | null, total: number) => {
  const p = work?.practice || {};
  return Boolean(total && p.net && p.scan && (p.reach || !isTimed(e)));
};

/** Copies released photos to the guests, a few at a time, until none is left. */
const busy = new Set<string>();
export async function pushOut(eventId: string): Promise<number> {
  if (busy.has(eventId)) return 0;
  busy.add(eventId);
  let sent = 0;
  try {
    let next: string | null = null;
    do {
      const d: { shared: number; next: string | null } = await api(`/events/${eventId}/share${next ? `?after=${encodeURIComponent(next)}` : ""}`, "POST");
      sent += d.shared;
      next = d.next;
    } while (next);
    return sent;
  } finally {
    busy.delete(eventId);
  }
}
