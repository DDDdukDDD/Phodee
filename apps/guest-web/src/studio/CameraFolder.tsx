import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type StudioEvent } from "./api";
import { lookFor, preparePhoto, uploadPhoto } from "./upload";

type Dir = FileSystemDirectoryHandle & {
  values(): AsyncIterable<FileSystemHandle>;
  queryPermission?(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" }): Promise<PermissionState>;
};
type Found = { key: string; handle: FileSystemFileHandle; size: number; at: number };

const PICTURE = /\.(jpe?g|png|webp)$/i;
const RAW = /\.(cr[23]|arw|nef|nrw|raf|dng|rw2|orf)$/i;

/** Camera programs often make a folder per day inside the one they are given. */
async function list(dir: Dir, known?: Set<string>, depth = 2, path = ""): Promise<{ pictures: Found[]; raws: string[] }> {
  const pictures: Found[] = [];
  const raws: string[] = [];
  for await (const h of dir.values()) {
    if (h.kind === "directory") {
      if (depth === 0) continue;
      // A folder inside may be made, renamed or removed while we look; the next look finds it.
      const inside = await list(h as Dir, known, depth - 1, `${path}${h.name}/`).catch(() => null);
      if (!inside) continue;
      pictures.push(...inside.pictures);
      raws.push(...inside.raws);
    } else if (PICTURE.test(h.name)) {
      if (known?.has(path + h.name)) continue;
      // The camera program may rename or remove a file while we look.
      const f = await (h as FileSystemFileHandle).getFile().catch(() => null);
      if (f) pictures.push({ key: `${path}${h.name}|${f.lastModified}`, handle: h as FileSystemFileHandle, size: f.size, at: f.lastModified });
    } else if (RAW.test(h.name)) raws.push(path + h.name);
  }
  return { pictures: pictures.sort((a, b) => a.at - b.at), raws };
}

/** Only Chrome and Edge on a computer let a page read a folder. */
export const canWatch = "showDirectoryPicker" in window;

/**
 * The chosen folder is kept in this browser, so a reload, a tab Chrome put to sleep or signing in again
 * needs at most one tap to carry on, not a hunt for the folder.
 */
type Saved = { dir: Dir; eventId: string };
const STORE = "189-camera";
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(STORE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("folder");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function remembered(): Promise<Saved | null> {
  try {
    const d = await db();
    return await new Promise((ok) => {
      const r = d.transaction("folder").objectStore("folder").get("camera");
      r.onsuccess = () => ok((r.result as Saved) || null);
      r.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}
async function remember(saved: Saved | null) {
  try {
    const d = await db();
    const t = d.transaction("folder", "readwrite").objectStore("folder");
    if (saved) t.put(saved, "camera");
    else t.delete("camera");
  } catch {}
}
const allowed = async (dir: Dir) => (dir.queryPermission ? (await dir.queryPermission({ mode: "read" })) === "granted" : true);

/** When this event's camera was last seen working, so a break can say since when. */
const aliveKey = (eventId: string) => `189_cam_alive_${eventId}`;

/** Watches the folder where the camera program saves, and adds each new photo to the event. */
export function useCameraFolder(event: StudioEvent | undefined, onAdded: () => Promise<unknown>, duty = "") {
  const [on, setOn] = useState<{ name: string } | null>(null);
  const [sent, setSent] = useState(0);
  const [trouble, setTrouble] = useState("");
  /** The folder being read for the first time; a big one takes a moment. */
  const [opening, setOpening] = useState("");
  /** Photos that were in the folder before it was chosen. They stay out unless asked for. */
  const [older, setOlder] = useState(0);
  const takeOlder = useRef<() => void>(() => {});
  const [lostAt, setLostAt] = useState(0);
  /** The folder used last time, when it is not being watched now. */
  const [before, setBefore] = useState<Dir | null>(null);
  /** The page opened again while this event's camera was on, and the browser wants a tap to carry on. */
  const [cutOff, setCutOff] = useState(false);
  const stopRef = useRef<() => void>(() => {});
  const latest = useRef({ into: "", duty, onAdded, event });
  latest.current = { into: event?.activeFolder || "", duty, onAdded, event };
  const eventId = event?.id;
  // Counts each event switch, so an answer that arrives late never starts watching for the wrong event.
  const turn = useRef(0);

  // Only one tab of this browser watches the camera, or every photo would be sent twice.
  const hold = useRef<(() => void) | null>(null);
  const watching = useRef(false);
  /** Gives the camera back to other tabs when this one ended up not watching. */
  const letGo = () => {
    if (watching.current) return;
    hold.current?.();
    hold.current = null;
  };
  const claim = (): Promise<boolean> => {
    if (hold.current || !navigator.locks) return Promise.resolve(true);
    return new Promise((ok) => {
      void navigator.locks
        .request("189-camera", { ifAvailable: true }, (lock) => {
          if (!lock) return ok(false);
          ok(true);
          return new Promise<void>((release) => (hold.current = release));
        })
        .catch(() => ok(true));
    });
  };
  const stop = useCallback(() => {
    stopRef.current();
    hold.current?.();
    hold.current = null;
  }, []);

  const watch = (dir: Dir, seen: Set<string>, oldRaws: string[], older: string[] = []) => {
    if (!eventId) return;
    stopRef.current();
    void remember({ dir, eventId });
    const key = `189_cam_${eventId}_${dir.name}`;
    const keep = () => {
      try {
        localStorage.setItem(key, JSON.stringify([...seen]));
      } catch {}
    };
    keep();
    const sizes = new Map<string, number>();
    const tries = new Map<string, number>();
    const raws = new Set(oldRaws);
    // Opening thousands of files every time is slow, so photos already sent are skipped by name.
    // Now and then all are opened: a camera may use an old name for a new photo.
    const known = new Set([...seen].map((k) => k.slice(0, k.lastIndexOf("|"))));
    let round = 0;
    let busy = false;
    let over = false;
    let count = 0;
    let misses = 0;
    // On their way now. A burst goes a few at a time, and the folder is still looked at meanwhile.
    const going = new Set<string>();
    /** In the album already, with the original still to follow. They no longer hold up the next photo. */
    const shownAlready = new Set<string>();
    let stuck = "";
    // A full trial event refuses photos; ask again only now and then, so a long day does not hammer it.
    let fullUntil = 0;
    let noted = 0;
    takeOlder.current = () => {
      for (const k of older) {
        seen.delete(k);
        known.delete(k.slice(0, k.lastIndexOf("|")));
      }
      keep();
      setOlder(0);
      void look();
    };

    type Shot = Awaited<ReturnType<typeof list>>["pictures"][number];
    const send = async (p: Shot) => {
      let ready;
      try {
        ready = await preparePhoto(await p.handle.getFile(), lookFor(latest.current.event, latest.current.duty));
      } catch {
        const n = (tries.get(p.key) || 0) + 1;
        tries.set(p.key, n);
        if (n >= 5) stuck = `เปิดไฟล์ ${p.handle.name} ไม่ได้`;
        return;
      }
      if (over) return;
      try {
        await uploadPhoto(eventId, ready, latest.current.into, latest.current.duty, () => {
          if (over || shownAlready.has(p.key)) return;
          shownAlready.add(p.key);
          stuck = "";
          setSent(++count);
          void look();
          void latest.current.onAdded();
        });
      } catch (err) {
        const full = err instanceof ApiError && err.code === "TRIAL_LIMIT";
        if (full) fullUntil = Date.now() + 30_000;
        stuck = full
          ? `${err.message} รูปที่เหลือยังอยู่ในกล้อง จะส่งต่อให้เองเมื่อเปิดงานจริง`
          : "ส่งรูปขึ้นไม่ได้ กำลังลองใหม่เอง ดูว่าเครื่องนี้มีเน็ต";
        if (!over) setTrouble(stuck);
        return;
      }
      stuck = "";
      seen.add(p.key);
      known.add(p.key.slice(0, p.key.lastIndexOf("|")));
      keep();
    };

    const look = async () => {
      if (busy || over || Date.now() < fullUntil) return;
      busy = true;
      let problem = "";
      try {
        const now = await list(dir, ++round % 10 ? known : undefined);
        misses = 0;
        if (Date.now() - noted > 15_000) {
          noted = Date.now();
          try {
            localStorage.setItem(aliveKey(eventId), String(noted));
          } catch {}
        }
        for (const p of now.pictures) {
          if (going.size - [...shownAlready].filter((k) => going.has(k)).length >= 3) break;
          if (seen.has(p.key) || going.has(p.key)) continue;
          // Wait until the camera program has finished writing.
          if (!p.size || sizes.get(p.key) !== p.size) {
            sizes.set(p.key, p.size);
            continue;
          }
          going.add(p.key);
          void send(p).finally(() => going.delete(p.key));
        }
        if (!problem && !going.size && count === 0 && now.raws.some((r) => !raws.has(r)) && now.pictures.every((p) => seen.has(p.key))) {
          problem = "กล้องส่งมาแต่ไฟล์ RAW ตั้งกล้องเป็น RAW+JPG แล้วถ่ายใหม่";
        }
      } catch {
        if (over) return;
        if (!(await allowed(dir).catch(() => true))) {
          // The browser took back its permission: one tap gives it again.
          stopRef.current();
          setBefore(dir);
          setCutOff(true);
          setLostAt(Date.now());
          setTrouble("เบราว์เซอร์ขออนุญาตโฟลเดอร์อีกครั้ง กด “ต่อกล้องอีกครั้ง” แล้วกดอนุญาต");
          return;
        }
        // A camera program busy writing can make one look fail. Only a lasting problem is worth telling.
        if (++misses >= 4) problem = `อ่านโฟลเดอร์ ${dir.name} ไม่ได้ กำลังลองใหม่เอง ถ้ายังไม่หาย ดูว่าโปรแกรมกล้องยังเปิดอยู่`;
      } finally {
        busy = false;
        if (!over) setTrouble(stuck || problem);
      }
    };

    // The camera program usually covers this window, and browsers slow down timers of covered pages.
    // A worker's timer keeps going.
    const url = URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),1000)"], { type: "text/javascript" }));
    const clock = new Worker(url);
    clock.onmessage = () => void look();
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    watching.current = true;
    stopRef.current = () => {
      over = true;
      watching.current = false;
      clock.terminate();
      URL.revokeObjectURL(url);
      window.removeEventListener("beforeunload", stay);
      stopRef.current = () => {};
      setOn(null);
      setOlder(0);
      setTrouble("");
    };
    setSent(0);
    setOlder(older.length);
    setBefore(null);
    setCutOff(false);
    setTrouble("");
    setOn({ name: dir.name });
    void look();
  };

  /** Says whether the camera is being watched now. */
  const start = async (dir: Dir, at: number): Promise<boolean> => {
    if (!(await claim())) {
      if (at !== turn.current) return false;
      setBefore(dir);
      setTrouble("กล้องต่ออยู่ในอีกแท็บหนึ่งแล้ว ใช้แท็บนั้น หรือปิดแท็บนั้นก่อนแล้วกดต่อที่นี่");
      return false;
    }
    setOpening(dir.name);
    try {
      const found = await list(dir);
      if (at !== turn.current) {
        letGo();
        return false;
      }
      const old = localStorage.getItem(`189_cam_${eventId}_${dir.name}`);
      // Joined before: photos taken while this page was closed are still new.
      if (old) watch(dir, new Set(JSON.parse(old)), found.raws);
      else {
        // A folder the camera program already uses holds other days' photos: only new ones come in by themselves.
        const older = found.pictures.map((p) => p.key);
        watch(dir, new Set(older), found.raws, older);
      }
      return true;
    } catch {
      letGo();
      if (at !== turn.current) return false;
      setBefore(dir);
      setTrouble("เปิดโฟลเดอร์นี้ไม่ได้ ดูว่าโปรแกรมกล้องยังเปิดอยู่ หรือเลือกโฟลเดอร์ใหม่");
      return false;
    } finally {
      setOpening("");
    }
  };

  // Photos must never slip into another event. On opening the page, the folder used for this event
  // carries on by itself when the browser still allows it; otherwise it waits for one tap.
  useEffect(() => {
    const at = ++turn.current;
    setBefore(null);
    setCutOff(false);
    if (eventId && canWatch) {
      void remembered().then(async (saved) => {
        if (!saved || at !== turn.current) return;
        if (saved.eventId === eventId && (await allowed(saved.dir).catch(() => false))) {
          if (at === turn.current) await start(saved.dir, at);
        } else if (at === turn.current) {
          setBefore(saved.dir);
          setCutOff(saved.eventId === eventId);
          setLostAt(Number(localStorage.getItem(aliveKey(eventId))) || 0);
        }
      });
    }
    return () => {
      turn.current++;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, stop]);

  const pick = async () => {
    let dir: Dir;
    try {
      dir = await (window as unknown as { showDirectoryPicker(o: object): Promise<Dir> }).showDirectoryPicker({
        id: "camera",
        mode: "read",
        // Most camera programs save under Pictures. The browser opens the last folder instead once there is one.
        startIn: "pictures",
      });
    } catch {
      return false; // Closed without choosing.
    }
    return start(dir, turn.current);
  };

  /** Carries on with the folder used last time, asking the browser again if it needs to. */
  const resume = async () => {
    const dir = before;
    if (!dir) return false;
    const at = turn.current;
    try {
      const ok = (await allowed(dir)) || (dir.requestPermission && (await dir.requestPermission({ mode: "read" })) === "granted");
      if (!ok) {
        setTrouble("ยังไม่ได้อนุญาต กดอีกครั้งแล้วเลือก “อนุญาต”");
        return false;
      }
    } catch {
      setTrouble("หาโฟลเดอร์เดิมไม่เจอ กดเลือกโฟลเดอร์ใหม่");
      return false;
    }
    return start(dir, at);
  };

  return {
    on,
    sent,
    trouble,
    opening,
    older,
    takeOlder: () => takeOlder.current(),
    lostAt,
    before: before && !on ? before.name : "",
    cutOff: cutOff && Boolean(before) && !on,
    pick,
    resume,
    /** The person chose to stop: the folder is forgotten too, so it does not join again by itself. */
    stop: () => {
      stop();
      setBefore(null);
      setCutOff(false);
      void remember(null);
    },
  };
}

export type CameraFolder = ReturnType<typeof useCameraFolder>;
