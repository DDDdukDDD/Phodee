import { useCallback, useEffect, useState } from "react";

/** Shots this close together are of the same guests. */
const PAUSE = 20_000;
/** Seconds to look at a finished card before its QR is made. */
export const LOOK = 6;

interface Shot {
  id: string;
  createdAt?: string;
  made?: boolean;
}
const timeOf = (p: Shot) => Date.parse(p.createdAt || "") || 0;

/**
 * The photos for the next card, from those that came in after `since`. A full set is closed at once, so people who
 * step in quickly each get their own card; a set to be shot again is dropped with "ไม่ใช้ชุดนี้". A shot too many,
 * left behind by the last card, is dropped once the next people start; a first burst with too few waits for more.
 */
export function nextSet<T extends Shot>(photos: T[], since: number, need: number): T[] {
  const waiting = photos.filter((p) => !p.made && timeOf(p) > since).sort((a, b) => timeOf(a) - timeOf(b));
  const pause = waiting.findIndex((p, i) => i > 0 && timeOf(p) - timeOf(waiting[i - 1]) > PAUSE);
  const extra = pause > 0 && pause < need && timeOf(waiting[0]) - since <= PAUSE && photos.some((p) => p.made && timeOf(p) === since);
  return waiting.slice(extra ? pause : 0).slice(0, need);
}

const keyOf = (eventId: string) => `189_auto_${eventId}`;

/**
 * Cards that make themselves: the design is chosen once, and each full set of new photos becomes a card with its QR.
 * On or off is kept in this browser, so a reload in the middle of an event carries on.
 */
export function useAuto<T extends Shot>(props: { eventId: string; photos: T[]; need: number; ready: boolean; refresh: () => Promise<unknown>; onSet: (set: T[]) => void; onMake: () => Promise<boolean> }) {
  const { eventId, photos, need, ready, refresh, onSet, onMake } = props;
  /** When the last photo already dealt with came in; null while it is off. */
  const [since, setSince] = useState<number | null>(() => {
    try {
      return Number(localStorage.getItem(keyOf(eventId))) || null;
    } catch {
      return null;
    }
  });
  const [held, setHeld] = useState(false);
  const [left, setLeft] = useState(LOOK);
  const keep = useCallback(
    (at: number | null) => {
      setSince(at);
      try {
        if (at) localStorage.setItem(keyOf(eventId), String(at));
        else localStorage.removeItem(keyOf(eventId));
      } catch {}
    },
    [eventId]
  );

  // Starting looks at the list once more, so a photo just taken to test the camera is not the first guest's.
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    // The photos' own times are used, as this computer's clock may be wrong.
    if (asked) keep(Math.max(1, ...photos.map(timeOf)));
  }, [asked]);

  const on = since !== null;
  const set = on ? nextSet(photos, since, need) : [];
  const full = set.length === need;
  const ids = set.map((p) => p.id).join(",");
  const running = on && !held && ready;

  useEffect(() => {
    if (running) onSet(set);
  }, [running, ids, need]);

  // A new shot starts the count again, so a burst is over before its card is made.
  useEffect(() => {
    setLeft(LOOK);
    if (!running || !full) return;
    const t = window.setInterval(() => setLeft((n) => n - 1), 1000);
    return () => window.clearInterval(t);
  }, [running, full, ids]);
  const past = () => keep(Math.max(...set.map(timeOf)));
  useEffect(() => {
    if (!running || !full || left > 0) return;
    // A card that could not be sent waits for a person instead of being tried for ever.
    void onMake().then((ok) => (ok ? past() : setHeld(true)));
  }, [left <= 0]);

  return {
    on,
    held,
    full: full && !held,
    count: set.length,
    left: Math.max(0, left),
    start: async () => {
      setHeld(false);
      await refresh();
      setAsked((n) => n + 1);
    },
    stop: () => keep(null),
    hold: () => setHeld(true),
    resume: () => setHeld(false),
    skip: past,
  };
}
