import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Back } from "./Back";
import { Cover, COVER } from "./Cover";
import { standIn } from "./lib/covers";
import { isBrand, bookingLink } from "./lib/guest";
import { firstLetter } from "./lib/marks";
import { Home } from "./Home";
import { MakeOwn } from "./MakeOwn";
import { accentStyle, isPast, thaiDate, type EventLook } from "./lib/guest";
import { savePicture, sendPicture } from "./lib/picture";
import { markWide } from "./lib/wide";
import { pack, zip, type Packed } from "./lib/zip";
import type { CoverText } from "./studio/api";
import type { Found } from "./FaceSearch";
import "./album.css";

const FaceSearch = lazy(() => import("./FaceSearch").then((m) => ({ default: m.FaceSearch })));

interface Item {
  uuid: string;
  stripUrl: string;
  folder?: string;
  thumb?: boolean;
  duty?: string;
  takenAt?: string;
  createdAt?: string;
}
export interface Album extends EventLook {
  id: string;
  coverUrl?: string | null;
  kind?: string;
  bookingUrl?: string;
  coverText?: CoverText | null;
  folders?: string[];
  /** Which writing of the list this is. The small file of newest photos names the one it belongs to. */
  version?: number;
  /** The studio lets guests look for themselves by face. */
  faces?: boolean;
  contact?: { name: string; logoUrl?: string | null; photographer?: string; phone?: string; lineId?: string };
  items: Item[];
}

/** Photos straight from the camera have a small copy, so a wall of hundreds opens quickly. */
const smallUrl = (x: Item) => (x.thumb ? x.stripUrl.replace(/\.jpg(?=\?|$)/, "_t.jpg") : x.stripUrl);
const kindOf = (x: Item) => (!x.thumb ? "card" : x.duty === "roam" ? "roam" : "backdrop");
const KINDS: Record<string, string> = { backdrop: "Backdrop", roam: "บรรยากาศ", card: "การ์ด" };
const n = (x: number) => x.toLocaleString("th-TH-u-nu-latn");

export const albumUrl = (r2: string, eventId: string) =>
  `${r2}/albums/${encodeURIComponent(eventId)}.json?t=${Math.floor(Date.now() / 30000)}`;

const touch = () => window.matchMedia("(pointer: coarse)").matches;
const bytesOf = async (x: Item) => {
  const r = await fetch(`${x.stripUrl}${x.stripUrl.includes("?") ? "&" : "?"}save=1`).catch(() => null);
  return r?.ok ? r.arrayBuffer().catch(() => null) : null;
};
const fileOf = (x: Item, bytes: ArrayBuffer) => new File([bytes], `photo_${x.uuid}.jpg`, { type: "image/jpeg" });
/** One zip holds this many: thousands of photos in one file would not fit in the browser's memory. */
const ZIP = 250;
/** What a phone's share menu takes in one go. */
const HAND = 20;

function Large(props: { items: Item[]; id: string; onId: (id: string) => void; onClose: () => void }) {
  const { items, id } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const at = Math.max(0, items.findIndex((x) => x.uuid === id));
  const x = items[at];
  const [file, setFile] = useState<File | "failed" | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  // In hand before the tap: Safari only opens the share sheet straight from one.
  useEffect(() => {
    let gone = false;
    setFile(null);
    setNote("");
    void bytesOf(x).then((b) => !gone && setFile(b ? fileOf(x, b) : "failed"));
    return () => {
      gone = true;
    };
  }, [x.uuid]);
  const step = (d: number) => props.onId(items[(at + d + items.length) % items.length].uuid);
  const hand = async (how: (f: File) => Promise<string>) => setNote(file instanceof File ? await how(file) : "แตะค้างที่รูป แล้วเลือก “บันทึกรูปภาพ”");
  const swipe = useRef(0);
  return (
    <dialog
      ref={ref}
      className="alv"
      aria-label="ดูรูป"
      onClose={props.onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
    >
      <img
        src={x.stripUrl}
        style={{ backgroundImage: x.thumb ? `url("${smallUrl(x)}")` : undefined }}
        alt="รูปที่เลือก"
        onTouchStart={(e) => (swipe.current = e.touches.length === 1 ? e.touches[0].clientX : 0)}
        onTouchEnd={(e) => {
          const d = swipe.current ? e.changedTouches[0].clientX - swipe.current : 0;
          if (Math.abs(d) > 60) step(d < 0 ? 1 : -1);
        }}
      />
      <div>
        <button type="button" className="alp" aria-label="รูปก่อนหน้า" onClick={() => step(-1)}>←</button>
        <button type="button" className="alp" aria-label="รูปถัดไป" onClick={() => step(1)}>→</button>
        <span>{n(at + 1)} จาก {n(items.length)}</span>
        <button type="button" className="alp als" onClick={() => ref.current?.close()}>ปิด</button>
        <button type="button" className="alp" disabled={!file} onClick={() => void hand(sendPicture)}>{touch() ? "ส่งต่อ" : "คัดลอกรูป"}</button>
        <button type="button" className="alg" disabled={!file} onClick={() => void hand(savePicture)}>{file ? "บันทึกรูปนี้" : "กำลังเตรียม"}</button>
      </div>
      <p role="status">{note}</p>
    </dialog>
  );
}

export function CloudAlbum({ r2PublicUrl, eventId }: { r2PublicUrl: string; eventId: string }) {
  const [album, setAlbum] = useState<Album | null | undefined>(undefined);
  const [zone, setZone] = useState("");
  const [kind, setKind] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState("");
  const [saving, setSaving] = useState("");
  const [busy, setBusy] = useState(false);
  /** Fetched and waiting for the tap that opens the phone's share menu. */
  const [ready, setReady] = useState<File[]>([]);
  const [shown, setShown] = useState(240);
  const many = useRef(0);
  const [seeking, setSeeking] = useState(false);
  /** The guest's own photos. Their numbers stay in this page's memory only, to look again for new photos. */
  const [me, setMe] = useState<(Found & { face: string }) | null>(null);
  const [newest, setNewest] = useState<Item[]>([]);

  useEffect(() => {
    let gone = false;
    let asked = 0;
    let version: number | undefined;
    const load = (v?: number) => {
      asked = Date.now();
      return fetch(v ? `${r2PublicUrl}/albums/${encodeURIComponent(eventId)}.json?v=${v}` : albumUrl(r2PublicUrl, eventId))
        .then((r) => (r.ok ? r.json() : null))
        .then((a) => {
          if (gone) return;
          many.current = a?.items?.length || 0;
          version = a?.version;
          setAlbum(a);
        })
        .catch(() => !gone && setAlbum((old) => old ?? null));
    };
    // A new photo must show within seconds. The newest few come in a tiny file of their own; the whole list is
    // heavy on a guest's phone, so it is fetched only when it changed, and not too often.
    let busy = false;
    const look = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const r = await fetch(`${r2PublicUrl}/albums/${encodeURIComponent(eventId)}.new.json`, { cache: "no-cache" });
        const now: { full: number; items: Item[] } | null = r.ok ? await r.json() : null;
        if (gone) return;
        if (now) setNewest((old) => (old.length === now.items.length && old.every((x, i) => x.uuid === now.items[i].uuid && x.stripUrl === now.items[i].stripUrl) ? old : now.items));
        const rest = many.current < 500 ? 15_000 : 90_000;
        // No small file: an event from before there was one.
        if (now ? now.full !== version && Date.now() - asked > rest : Date.now() - asked > 30_000) await load(now?.full);
      } catch {
        // The line is gone for a moment; the next round tries again.
      } finally {
        busy = false;
      }
    };
    void load().then(look);
    const timer = window.setInterval(() => void look(), 3000);
    const back = () => void look();
    document.addEventListener("visibilitychange", back);
    return () => {
      gone = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [r2PublicUrl, eventId]);

  useEffect(() => {
    if (album?.title) document.title = album.title;
  }, [album?.title]);

  // The practice run before the event: tells the Studio that a phone really got here.
  const found = Boolean(album);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("try") || "";
    if (found && /^[a-f0-9]{16}$/.test(code)) void fetch(`/api/public/practice/${encodeURIComponent(eventId)}/${code}`, { method: "POST" }).catch(() => {});
  }, [found, eventId]);
  // And when a new photo is really on the screen here: small copy loaded, not only heard of.
  const told = useRef<Set<string> | null>(null);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("try") || "";
    if (!found || !/^[a-f0-9]{16}$/.test(code)) return;
    const first = !told.current;
    const known = (told.current ??= new Set());
    const fresh = newest.filter((x) => x.thumb && !known.has(x.uuid));
    // Many at once are the ones that were here before the scan.
    const old = first || fresh.length > 5;
    for (const x of fresh) {
      known.add(x.uuid);
      if (old || known.size > 60) continue;
      const pic = new Image();
      pic.onload = () => void fetch(`/api/public/practice/${encodeURIComponent(eventId)}/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uuid: x.uuid }) }).catch(() => {});
      pic.src = smallUrl(x);
    }
  }, [newest, found, eventId]);

  const items = useMemo(() => {
    const at = (x: Item) => x.takenAt || x.createdAt || "";
    // The small file is always the later word on a photo that is in both.
    const late = new Set(newest.map((x) => x.uuid));
    return [...newest, ...(album?.items || []).filter((x) => !late.has(x.uuid))].sort((a, b) => at(b).localeCompare(at(a)));
  }, [album, newest]);
  const kinds = Object.keys(KINDS).filter((k) => items.some((x) => kindOf(x) === k));
  const list = kind ? items.filter((x) => kindOf(x) === kind) : items;
  // Parts of the day in the order they happened, each with its own photos; the rest comes last.
  const parts = useMemo(() => {
    const names = new Set([...(album?.folders || []), ...list.map((x) => x.folder || "")]);
    names.delete("");
    return [...names, ""].map((name) => ({ name, items: list.filter((x) => (x.folder || "") === name) })).filter((p) => p.items.length);
  }, [album, list.length, kind]);
  const own = useMemo(() => {
    if (!me) return null;
    const all = new Map(items.map((x) => [x.uuid, x]));
    return [{ name: "น่าจะใช่คุณ", items: me.sure }, { name: "อาจใช่ ช่วยดูอีกที", items: me.maybe }].map((g) => ({ name: g.name, items: g.items.flatMap((u) => all.get(u) || []) })).filter((g) => g.items.length);
  }, [me, items]);
  const split = Boolean(own) || parts.length > 1;
  const seen = own ? own : split && parts.some((p) => p.name === zone) && zone ? parts.filter((p) => p.name === zone) : parts;
  const flat = seen.flatMap((p) => p.items);

  // More is drawn as the guest gets near the end.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => setShown(240), [kind, zone, me]);
  useEffect(() => {
    if (!end.current || shown >= flat.length) return;
    const eye = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setShown((s) => s + 240), { rootMargin: "1200px" });
    eye.observe(end.current);
    return () => eye.disconnect();
  }, [shown, flat.length]);

  if (album === undefined) return <main className="page message mute">กำลังเปิดอัลบั้ม</main>;
  if (!album) return <Home title="ไม่พบอัลบั้มนี้" note="ลิงก์อาจไม่ครบ หรือครบกำหนดเก็บรูปแล้ว ลองเปิดจากรหัสใต้รูป" />;
  if (isPast(album.expiresAt)) {
    return <Home title="อัลบั้มนี้ปิดแล้ว" note="ครบกำหนดเก็บรูปของงานนี้ กรุณาติดต่อเจ้าของงาน" />;
  }

  const line = `https://line.me/R/msg/text/?${encodeURIComponent(
    `${album.title || "อัลบั้มรูป"} ${window.location.origin}/album/${album.id}?openExternalBrowser=1`
  )}`;
  // Set when a guest came here from their own card.
  const mine = (new URLSearchParams(window.location.search).get("photo") || "").replace(/[^\w-]/g, "");
  const hand = touch();
  const cover = album.coverUrl || items.find((x) => x.thumb)?.stripUrl || standIn(album.kind);
  const words = album.coverText?.words.trim() ? album.coverText : { ...COVER, font: "plain" as const, x: 50, y: 82, words: `${album.title || "อัลบั้มรูป"}\n${album.dateText || ""}` };
  const who = album.contact;

  const saveZip = async (all: Item[]) => {
    setBusy(true);
    let missed = 0;
    let got = 0;
    const rounds = Math.ceil(all.length / ZIP);
    for (let z = 0; z < rounds; z++) {
      const part = all.slice(z * ZIP, (z + 1) * ZIP);
      const files: Packed[] = [];
      for (let i = 0; i < part.length; i += 6) {
        setSaving(`กำลังเตรียม ${n(z * ZIP + Math.min(i + 6, part.length))} จาก ${n(all.length)} รูป อย่าเพิ่งปิดหน้านี้`);
        await Promise.all(
          part.slice(i, i + 6).map(async (x, k) => {
            const bytes = await bytesOf(x);
            // Numbered from the first photo of the day.
            const no = String(all.length - (z * ZIP + i + k)).padStart(4, "0");
            if (bytes) files.push(pack(`${no}_${x.uuid}.jpg`, new Uint8Array(bytes)));
            else missed++;
          })
        );
      }
      if (!files.length) continue;
      got += files.length;
      const url = URL.createObjectURL(zip(files.sort((a, b) => a.name.localeCompare(b.name))));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(album.title || "album").replace(/[\\/:*?"<>|]/g, "-")}${rounds > 1 ? ` ${z + 1} จาก ${rounds}` : ""}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
    setBusy(false);
    setSaving(!got ? "โหลดไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง" : missed ? `ขาดไป ${n(missed)} รูป ลองอีกครั้ง` : rounds > 1 ? `บันทึกแล้ว ${rounds} ไฟล์ ถ้าเบราว์เซอร์ถาม กดอนุญาตให้โหลดหลายไฟล์` : "บันทึกลงเครื่องแล้ว");
  };
  const savePicked = async () => {
    const all = items.filter((x) => picked.includes(x.uuid));
    if (!hand) {
      if (all.length > 3) await saveZip(all);
      else {
        for (const x of all) {
          const b = await bytesOf(x);
          if (b) setSaving(await savePicture(fileOf(x, b)));
        }
      }
      setPicked([]);
      return;
    }
    if (all.length > HAND) return setSaving(`มือถือบันทึกได้ครั้งละ ${HAND} รูป เลือกน้อยลงแล้วลองใหม่`);
    setBusy(true);
    const files: File[] = [];
    for (const [i, x] of all.entries()) {
      setSaving(`กำลังเตรียม ${i + 1} จาก ${all.length}`);
      const b = await bytesOf(x);
      if (b) files.push(fileOf(x, b));
    }
    setBusy(false);
    if (!files.length) return setSaving("โหลดไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง");
    setSaving("พร้อมแล้ว");
    setReady(files);
  };
  const finish = async () => {
    // Android downloads each one; an iPhone keeps them in Photos through its share menu.
    const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
    if (apple && navigator.canShare?.({ files: ready })) await navigator.share({ files: ready }).catch(() => {});
    else for (const f of ready) await savePicture(f);
    setReady([]);
    setPicked([]);
    setSaving("บันทึกแล้ว");
  };
  let left = shown;
  return (
    <div className="alb" style={accentStyle(album.themeAccent)}>
      {mine && <Back to={`/p/${mine}`} label="กลับรูปของฉัน" />}
      <header className="alc">
        {cover && <img className="abl" src={cover} alt="" aria-hidden="true" />}
        <h1 className="vh">{album.title}</h1>
        <Cover src={cover} look={words} />
      </header>
      <div className="alt">
        <div className="ain">
          <p>{album.expiresAt ? <>เก็บรูปได้ถึง <b>{thaiDate(album.expiresAt)}</b></> : `${n(items.length)} รูป`}</p>
          {items.length > 0 && (
            <div>
              <button type="button" disabled={busy} onClick={() => (hand ? setSaving("โหลดทุกรูปครั้งเดียวทำได้จากคอม เปิดลิงก์นี้ในคอม หรือแตะ ✓ เลือกรูปที่ชอบ") : void saveZip(own && flat.length ? flat : items))}>{own && flat.length ? "โหลดรูปของฉัน" : "โหลดทุกรูป"}</button>
              <a href={line} target="_blank" rel="noreferrer">ส่งเข้า LINE</a>
            </div>
          )}
        </div>
        {!own && kinds.length > 1 && (
          <div className="atb" role="group" aria-label="หมวดรูป">
            {["", ...kinds].map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => (setKind(k), setZone(""))}>
                {k ? KINDS[k] : "ทั้งหมด"} <span>{n(k ? items.filter((x) => kindOf(x) === k).length : items.length)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {saving && !ready.length && <p className="asv" role="status">{saving} {!busy && <button type="button" onClick={() => setSaving("")}>ปิด</button>}</p>}
      {own ? (
        <div className="afm">
          <p role="status">{flat.length ? <>เจอ <b>{n(flat.length)} รูป</b> ที่น่าจะมีคุณ</> : "ยังไม่เจอรูปของคุณ รูปที่เพิ่งถ่ายอาจต้องรอสักครู่ หรือลองถ่ายหน้าตรงในที่สว่าง"}</p>
          <button type="button" onClick={() => setSeeking(true)}>ค้นหาใหม่</button>
          <button type="button" onClick={() => setMe(null)}>ดูทุกรูป</button>
        </div>
      ) : (
        album.faces && items.length > 0 && (
          <div className="afm">
            <button type="button" className="afb" onClick={() => setSeeking(true)}>ค้นหารูปของฉัน</button>
          </div>
        )
      )}
      {!own && split && (
        <nav className="ach" aria-label="ช่วงของงาน">
          {["", ...parts.map((p) => p.name).filter(Boolean)].map((z) => (
            <button key={z} type="button" aria-pressed={zone === z} onClick={() => setZone(z)}>{z || "ทุกช่วง"}</button>
          ))}
        </nav>
      )}
      <main>
        {seen.map((p) => {
          const show = p.items.slice(0, Math.max(0, left));
          left -= p.items.length;
          return (
            <section key={p.name} aria-label={p.name || undefined}>
              {split && show.length > 0 && <h2>{p.name || "รูปอื่นในงาน"} <span>{n(p.items.length)} รูป</span></h2>}
              <div className="agr">
                {show.map((x) => (
                  <div key={x.uuid} className={`agi ${x.thumb ? "" : "cd"}`}>
                    <button type="button" onClick={() => setOpen(x.uuid)}>
                      <img src={smallUrl(x)} onLoad={x.thumb ? undefined : markWide} loading="lazy" decoding="async" alt={x.thumb ? "รูปจากงาน" : "การ์ด"} />
                    </button>
                    <button type="button" className="atk" aria-pressed={picked.includes(x.uuid)} aria-label="เลือกรูปนี้" onClick={() => (setReady([]), setPicked((l) => (l.includes(x.uuid) ? l.filter((y) => y !== x.uuid) : [...l, x.uuid])))}>✓</button>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
        {!items.length && <p className="anone">รูปกำลังทยอยมา เปิดหน้านี้ไว้ได้เลย</p>}
        <div ref={end} />
      </main>
      {bookingLink(album) && (
        <a className="abk" href={bookingLink(album)} target="_blank" rel="noreferrer">ติดต่อหรือจองคิวกับ {who?.name || album.studioCredit || "ช่างภาพของงานนี้"}</a>
      )}
      {!isBrand(album.plan) && <div className="amk"><MakeOwn plan={album.plan} /></div>}
      <footer className="aft">
        {picked.length ? (
          <>
            <b>เลือก {n(picked.length)} รูป</b>
            <button type="button" className="aln" onClick={() => (setPicked([]), setReady([]), setSaving(""))}>ยกเลิก</button>
            {ready.length ? <button type="button" className="alg" onClick={() => void finish()}>เก็บลงเครื่อง</button> : <button type="button" className="alg" disabled={busy} onClick={() => void savePicked()}>{busy ? "กำลังเตรียม" : "บันทึก"}</button>}
          </>
        ) : who ? (
          <>
            {who.logoUrl || album.logoUrl ? <img src={(who.logoUrl || album.logoUrl)!} alt="" /> : <span className="alt" aria-hidden="true">{firstLetter(who.name)}</span>}
            <div>
              <b>{who.name}</b>
              <p>
                {who.photographer && <span>{who.photographer}</span>}
                {who.lineId && <a href={`https://line.me/R/ti/p/${encodeURIComponent(who.lineId)}`} target="_blank" rel="noreferrer">LINE {who.lineId}</a>}
                {who.phone && <a href={`tel:${who.phone.replace(/[^\d+]/g, "")}`}>โทร {who.phone}</a>}
              </p>
            </div>
          </>
        ) : (
          <b>{items.length ? "แตะ ✓ บนรูปที่ชอบ เพื่อเก็บหลายรูป" : album.studioCredit || ""}</b>
        )}
      </footer>
      {seeking && (
        <Suspense fallback={null}>
          <FaceSearch
            eventId={album.id}
            onClose={() => setSeeking(false)}
            onFound={(f, face) => {
              setMe({ ...f, face });
              setPicked([]);
              setReady([]);
              setSeeking(false);
            }}
          />
        </Suspense>
      )}
      {open && <Large items={flat} id={open} onId={setOpen} onClose={() => setOpen("")} />}
    </div>
  );
}
