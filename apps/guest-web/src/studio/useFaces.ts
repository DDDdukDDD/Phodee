import { useEffect, useRef, useState } from "react";
import type { Reader } from "../faces/reader";
import { packFace } from "../lib/faces";
import { api, type StudioEvent } from "./api";
import { photoIn, sendingNow } from "./upload";

/** Phones leave new photos to a computer that is open on the same event, and help only with what stays unread. */
const PHONE_WAIT = 60;
const HOLD = 40;

const fetchPhoto = async (url: string): Promise<Blob> => {
  const r = await fetch(url, { credentials: "same-origin" });
  if (!r.ok) throw new Error(String(r.status));
  return r.blob();
};

/** Reads faces after photos are out, never before, and only while nothing is on its way to the guests. */
export function useFaces(event: StudioEvent | null): { done: number; total: number } | null {
  const on = event?.faces === 1;
  const eventId = event?.id;
  const [state, setState] = useState<{ done: number; total: number } | null>(null);
  const held = useRef(new Map<string, Blob>());
  useEffect(() => {
    setState(null);
    held.current.clear();
    if (!on || !eventId) return;
    const phone = window.matchMedia("(pointer: coarse)").matches;
    let over = false;
    let reader: Reader | null = null;
    let wake = () => {};
    const rest = (ms: number) =>
      new Promise<void>((go) => {
        const t = window.setTimeout(go, ms);
        wake = () => (window.clearTimeout(t), go());
      });
    // In hand already: no need to fetch it again. The oldest give way; they are fetched later.
    const take = (e: string, id: string, file: Blob) => {
      if (e !== eventId) return;
      held.current.set(id, file);
      if (held.current.size > HOLD) held.current.delete(held.current.keys().next().value!);
      if (!phone) wake();
    };
    photoIn.add(take);
    const calm = async () => {
      while (!over && sendingNow()) await rest(400);
    };
    void (async () => {
      const bad = new Map<string, number>();
      await rest(phone ? 8000 : 1500);
      while (!over) {
        try {
          const d = await api<{ todo: { id: string; url: string }[]; done: number; total: number }>(`/events/${eventId}/faces${phone ? `?older=${PHONE_WAIT}` : ""}`);
          if (over) break;
          setState({ done: d.done, total: d.total });
          const todo = d.todo.filter((x) => (bad.get(x.id) || 0) < 3);
          if (!todo.length) {
            await rest(phone ? 45_000 : 20_000);
            continue;
          }
          reader ??= (await import("../faces/reader")).makeReader();
          await reader.ready();
          // A few at a time, so a second device sees soon what is done.
          const items: { id: string; faces: string[] }[] = [];
          for (const x of todo.slice(0, 8)) {
            await calm();
            if (over) break;
            try {
              const file = held.current.get(x.id) || (await fetchPhoto(x.url));
              items.push({ id: x.id, faces: (await reader.read(file)).map((f) => packFace(f.v)) });
              held.current.delete(x.id);
            } catch {
              bad.set(x.id, (bad.get(x.id) || 0) + 1);
            }
          }
          if (items.length && !over) await api(`/events/${eventId}/faces`, "POST", { items });
          else if (!items.length) await rest(5000);
        } catch {
          // No line, or the search was just switched off: nobody is waiting for this, so try again quietly.
          await rest(15_000);
        }
      }
    })();
    return () => {
      over = true;
      wake();
      photoIn.delete(take);
      held.current.clear();
      reader?.close();
    };
  }, [on, eventId]);
  return state;
}
