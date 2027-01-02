import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { smoothSkin } from "../../../../../packages/shared/src/skin";
import { DEFAULT_CLOUD_LAB, glow, type CloudPhotoLab } from "../../lib/canvasComposer";
import { colour, cut, develop, keepLut, loadLut, openPicture, type Picture } from "../../lib/darkroom";
import { colourOf, type Edit, frame, isPlain, packTable, plainShape, PLAIN, readCube, shapeOf, type Table } from "../../lib/develop";
import { TONES } from "../../../../../packages/shared/src/tone";
import { api, ApiError, type Photo, type StudioEvent } from "../api";
import { tidyFine, type CardStyle } from "../cardStyle";
import { hasLut, LUT_LOCKED } from "../../lib/prices";
import { Slider } from "../Slider";
import { num } from "./words";
import "./develop.css";

type Lut = { id: string; name: string };
type Duty = "backdrop" | "roam";
const SIZE = 1300;
const same = (a: Edit, b: Edit) => JSON.stringify(a) === JSON.stringify(b);
/** The last photo's settings, for the next one. Kept while the page is open. */
let copied: Edit | null = null;

const SHAPES: [string, number][] = [["เดิม", 0], ["1:1", 1], ["4:5", 4 / 5], ["2:3", 2 / 3], ["16:9", 16 / 9]];
const LIGHT: [keyof Edit, string][] = [["contrast", "คอนทราสต์"], ["highlights", "ไฮไลต์"], ["shadows", "เงา"]];
const COLOUR: [keyof Edit, string][] = [["temp", "อุณหภูมิสี"], ["tint", "ทินต์"], ["saturation", "ความสด"]];
const TABS = ["โทน", "แสง", "สี", "ครอป"] as const;

export function lookName(e: Edit | null | undefined): string {
  if (!e) return "ตามกล้อง";
  if (e.lut) return "LUT";
  return e.tone === "original" ? "ปรับเอง" : TONES.find((t) => t.id === e.tone)?.label || "ปรับเอง";
}

/** Sends one developed photo. A plain edit brings the original back. */
async function save(p: Photo, e: Edit, open?: Picture & { bytes: number }): Promise<Partial<Photo>> {
  const raw = p.edit ? p.rawUrl : p.url;
  if (!raw) throw new ApiError("ไฟล์ต้นฉบับของรูปนี้ยังส่งไม่ถึง รอสักครู่แล้วลองใหม่", 409, "RAW_LATE");
  const pic = open ?? (await openPicture(raw));
  const plain = isPlain(e);
  const d = await develop(pic, e);
  const fd = new FormData();
  fd.append("edit", plain ? "" : JSON.stringify(e));
  if (!plain) fd.append("file", d.file, "photo.jpg");
  fd.append("thumb", d.thumb, "thumb.jpg");
  fd.append("width", String(d.width));
  fd.append("height", String(d.height));
  fd.append("rawBytes", String(pic.bytes));
  const r = await api<{ url: string; thumbUrl: string }>(`/photos/${p.id}/edit`, "POST", fd);
  return { url: r.url, thumbUrl: r.thumbUrl, edit: plain ? undefined : e, rawUrl: plain ? undefined : raw, width: d.width, height: d.height };
}

/** One small sample of a tone, drawn from the photo in front. */
function Tile(props: { pic: Picture | null; edit: Edit; label: string; on: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { pic, edit } = props;
  useEffect(() => {
    if (!pic) return;
    let gone = false;
    void loadLut(edit.lut).then((lut) => {
      const c = ref.current;
      if (gone || !c) return;
      const s = cut(pic, { ...PLAIN, ratio: 4 / 3 }, 132);
      colour(s, edit, lut);
      c.width = s.width;
      c.height = s.height;
      c.getContext("2d")!.drawImage(s, 0, 0);
    }, () => {});
    return () => {
      gone = true;
    };
  }, [pic, edit.tone, edit.lut]);
  return (
    <button type="button" className="tl1" aria-pressed={props.on} onClick={props.onPick}>
      <canvas ref={ref} width={132} height={99} />
      <span>{props.label}</span>
    </button>
  );
}

function Histogram({ bars }: { bars: number[] }) {
  const d = `M0 40 ${bars.map((v, i) => `L${i * (128 / (bars.length - 1))} ${40 - v * 38}`).join(" ")} L128 40Z`;
  return <svg className="hst" viewBox="0 0 128 40" preserveAspectRatio="none" role="img" aria-label="กราฟความสว่างของรูป"><path d={d} /></svg>;
}

/**
 * Developing photos. One: everything, with turning and cropping. Several: one setting of colours for all of them.
 * look: what new photos of a duty get by themselves. card: every photo of a card, kept with the card.
 */
export function Develop(props: {
  event: StudioEvent;
  mode: "one" | "many" | "look" | "card";
  duty?: Duty;
  card?: { edit: Edit; lab: CloudPhotoLab; onUse: (e: Edit, lab: CloudPhotoLab) => void };
  /** The photos to work on; for a look, the ones to try it on. */
  items: Photo[];
  start?: string;
  owner: boolean;
  onPhoto?: (id: string, change: Partial<Photo>) => void;
  onChanged?: () => Promise<unknown>;
  onEventChanged?: () => Promise<void>;
  onClose: (last?: string) => void;
  notify: (m: string) => void;
}) {
  const { event, mode, duty = "roam", items, notify, card } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  // By id, not by place: new photos keep coming in above while one is being worked on.
  const [id, setId] = useState(() => (items.find((p) => p.id === props.start) ?? items[0])?.id);
  const at = Math.max(0, items.findIndex((p) => p.id === id));
  const photo = items[at] as Photo | undefined;
  const was = card ? card.edit : mode === "look" ? event.looks?.[duty] : photo?.edit;
  const [edit, setEdit] = useState<Edit>(was ?? PLAIN);
  const [lab, setLab] = useState<CloudPhotoLab>(card?.lab ?? DEFAULT_CLOUD_LAB);
  const [pic, setPic] = useState<(Picture & { bytes: number }) | null>(null);
  const [bad, setBad] = useState("");
  const [before, setBefore] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("โทน");
  const [luts, setLuts] = useState<Lut[]>([]);
  const [table, setTable] = useState<Table | null>(null);
  const [bars, setBars] = useState<number[]>([]);
  const [job, setJob] = useState<{ done: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [older, setOlder] = useState(false);
  const halt = useRef(false);
  const single = mode === "one";
  // Without LUT in the plan, only one this event already uses is offered.
  const own = hasLut(event.plan);
  const mine = own ? luts : luts.filter((l) => JSON.stringify([event.looks, event.cardStyle, photo?.edit]).includes(l.id));
  const set = (e: Partial<Edit>) => (setBefore(false), setEdit((x) => ({ ...x, ...e })));
  const start = was ?? PLAIN;
  const changed = !same(edit, mode === "many" ? PLAIN : start) || Boolean(card && (lab.skin !== card.lab.skin || lab.softGlow !== card.lab.softGlow));
  const untouched = isPlain(edit) && !lab.skin && !lab.softGlow;

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    void api<{ luts: Lut[] }>("/luts").then((d) => setLuts(d.luts), () => {});
    return () => void (halt.current = true);
  }, []);

  // A card is made from the photo as guests see it.
  const raw = photo ? (photo.edit && !card ? photo.rawUrl : photo.url) : "/demo-photos/backdrop_01_couple_classic.jpg";
  useEffect(() => {
    let gone = false;
    setPic(null);
    setBad("");
    setBefore(false);
    if (single) setEdit(photo?.edit ?? PLAIN);
    if (!raw) return void setBad("ไฟล์ต้นฉบับของรูปนี้ยังส่งไม่ถึง รอสักครู่แล้วเปิดใหม่");
    openPicture(raw).then((p) => !gone && setPic(p), (e: Error) => !gone && setBad(e.message));
    return () => {
      gone = true;
    };
  }, [photo?.id, raw]);

  useEffect(() => {
    let gone = false;
    setTable(null);
    loadLut(edit.lut).then((t) => !gone && setTable(t), (e: Error) => !gone && notify(e.message));
    return () => {
      gone = true;
    };
  }, [edit.lut]);

  // The cut photo is kept, so moving a colour slider only redoes the colours.
  const shown = before ? { ...PLAIN, ...shapeOf(edit) } : edit;
  const shape = JSON.stringify(shapeOf(edit));
  const skin = before ? 0 : lab.skin;
  const base = useMemo(() => {
    const c = pic && cut(pic, edit, SIZE);
    if (c && skin) {
      const ctx = c.getContext("2d")!;
      const d = ctx.getImageData(0, 0, c.width, c.height);
      smoothSkin(d.data, c.width, c.height, skin);
      ctx.putImageData(d, 0, 0);
    }
    return c;
  }, [pic, shape, skin]);
  useEffect(() => {
    const c = view.current;
    if (!base || !c || (edit.lut && !table && !before)) return;
    const id = requestAnimationFrame(() => {
      if (c.width !== base.width || c.height !== base.height) {
        c.width = base.width;
        c.height = base.height;
      }
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(base, 0, 0);
      colour(c, shown, table, 2400);
      if (!before) glow(c, lab.softGlow, Math.min(c.width, c.height) / 1000);
      const small = document.createElement("canvas");
      small.width = small.height = 96;
      const s = small.getContext("2d", { willReadFrequently: true })!;
      s.drawImage(c, 0, 0, 96, 96);
      const px = s.getImageData(0, 0, 96, 96).data;
      const n = new Array(64).fill(0);
      for (let i = 0; i < px.length; i += 4) n[Math.min(63, (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) >> 2)]++;
      // One tall spike of pure white should not flatten the rest.
      const top = [...n].sort((a, b) => b - a)[2] || 1;
      setBars(n.map((v) => Math.min(1, v / top)));
    });
    return () => cancelAnimationFrame(id);
  }, [base, table, lab.softGlow, before, JSON.stringify(shown)]);

  const close = () => {
    if (job) return;
    if (changed && !asking) return setAsking(true);
    ref.current?.close();
  };
  const go = (n: number) => {
    setAsking(false);
    setId(items[Math.min(items.length - 1, Math.max(0, at + n))]?.id);
  };

  /** Runs over many photos, two at a time. Each keeps its own crop. */
  const runAll = async (list: Photo[], colours: Edit) => {
    halt.current = false;
    let done = 0;
    let failed = 0;
    setJob({ done, total: list.length });
    const todo = [...list];
    const lane = async () => {
      for (let p = todo.shift(); p && !halt.current; p = todo.shift()) {
        try {
          props.onPhoto?.(p.id, await save(p, { ...colours, ...shapeOf(p.edit ?? PLAIN) }));
        } catch {
          failed++;
        }
        setJob({ done: ++done, total: list.length });
      }
    };
    await Promise.all([lane(), lane()]);
    setJob(null);
    return { done: done - failed, failed };
  };
  const said = (r: { done: number; failed: number }) => `แต่งแล้ว ${num(r.done)} รูป${r.failed ? ` อีก ${num(r.failed)} รูปทำไม่ได้ ลองใหม่อีกครั้ง` : ""}`;

  const keep = async () => {
    if (busy || job) return;
    setBusy(true);
    try {
      if (card) {
        card.onUse(edit, lab);
        ref.current?.close();
      } else if (single && photo && pic) {
        props.onPhoto?.(photo.id, await save(photo, edit, pic));
        copied = colourOf(edit);
        notify(isPlain(edit) ? "กลับเป็นรูปเดิมแล้ว" : "บันทึกแล้ว");
        void props.onChanged?.();
        if (at < items.length - 1) go(1);
        else ref.current?.close();
      } else if (mode === "many") {
        const r = await runAll(items, colourOf(edit));
        copied = colourOf(edit);
        notify(said(r));
        void props.onChanged?.();
        ref.current?.close();
      } else {
        const look = colourOf(edit);
        await api(`/events/${event.id}`, "PATCH", { looks: { [duty]: isPlain(look) ? null : look } });
        await props.onEventChanged?.();
        let text = isPlain(look) ? "รูปใหม่จะเป็นสีตามกล้อง" : "รูปใหม่จะใช้โทนนี้เอง";
        if (older) {
          // Photos somebody developed by hand stay as they are.
          const old = JSON.stringify(event.looks?.[duty] ?? null);
          const list: Photo[] = [];
          let next = "";
          do {
            const d = await api<{ photos: Photo[]; next: string | null }>(`/events/${event.id}/photos?duty=${duty}${next && `&before=${encodeURIComponent(next)}`}`);
            list.push(...d.photos.filter((p) => !p.edit || JSON.stringify(colourOf(p.edit)) === old));
            next = d.next || "";
          } while (next && !halt.current);
          text = said(await runAll(list, look));
          void props.onChanged?.();
        }
        notify(text);
        ref.current?.close();
      }
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addLut = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(ev.target.files || []);
    ev.target.value = "";
    for (const f of files) {
      try {
        if (f.size > 40e6) throw new Error("ไฟล์นี้ใหญ่เกินไป ใช้ไฟล์ LUT นามสกุล .cube");
        const { table: t } = readCube(await f.text());
        const fd = new FormData();
        fd.append("name", f.name.replace(/\.[^.]+$/, ""));
        fd.append("table", new Blob([packTable(t)]), "table.bin");
        const { lut } = await api<{ lut: Lut }>("/luts", "POST", fd);
        keepLut(lut.id, t);
        setLuts((l) => [...l, lut]);
        set({ lut: lut.id, tone: "original", strength: 100 });
      } catch (err) {
        notify((err as Error).message);
      }
    }
  };
  const dropLut = async (id: string) => {
    try {
      await api(`/luts/${id}`, "DELETE");
      setLuts((l) => l.filter((x) => x.id !== id));
      set({ lut: "" });
      notify("ลบ LUT แล้ว รูปที่แต่งไปแล้วไม่เปลี่ยน");
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const f = pic && frame(pic.width, pic.height, edit);
  const canMove = Boolean(single && f && (f.roomX > 1 || f.roomY > 1));
  const drag = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canMove || !f) return;
    const c = ev.currentTarget;
    c.setPointerCapture(ev.pointerId);
    const k = f.fw / c.getBoundingClientRect().width;
    const from = { x: ev.clientX, y: ev.clientY, ex: edit.x, ey: edit.y };
    const lim = (v: number) => Math.min(1, Math.max(-1, v));
    const move = (e: PointerEvent) => {
      const [dx, dy] = [(e.clientX - from.x) * k, (e.clientY - from.y) * k];
      const ix = dx * Math.cos(f.rad) + dy * Math.sin(f.rad);
      const iy = -dx * Math.sin(f.rad) + dy * Math.cos(f.rad);
      set({ ...(f.roomX > 1 && { x: lim(from.ex - ix / f.roomX) }), ...(f.roomY > 1 && { y: lim(from.ey - iy / f.roomY) }) });
    };
    const up = () => {
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
  };

  const slider = (k: keyof Edit, label: string, o: { min?: number; max?: number; step?: number; rest?: number; text?: string } = {}) => (
    <Slider key={k} id={`dv-${k}`} label={label} value={edit[k] as number} min={o.min ?? -100} max={o.max ?? 100} step={o.step} rest={o.rest ?? 0} text={o.text} onChange={(v) => set({ [k]: v })} />
  );
  const sign = (v: number, d: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}`;
  // A frame already chosen says which way it stands; otherwise the photo does.
  const tall = edit.ratio && edit.ratio !== 1 ? edit.ratio < 1 : pic ? (edit.turn % 2 ? pic.width > pic.height : pic.height > pic.width) : false;
  const where = duty === "roam" ? "บรรยากาศ" : "Backdrop";
  const title = card ? "ปรับรูปบนการ์ด" : single ? "แต่งรูป" : mode === "many" ? `แต่ง ${num(items.length)} รูป` : `โทนของงาน · ${where}`;
  const pct = job ? Math.round((job.done / Math.max(1, job.total)) * 100) : 0;
  const mark = (t: string) => (t === "โทน" ? edit.tone !== "original" || Boolean(edit.lut) : t === "แสง" ? Boolean(edit.exposure || edit.contrast || edit.highlights || edit.shadows) : t === "สี" ? Boolean(edit.temp || edit.tint || edit.saturation || edit.sharpen || lab.skin || lab.softGlow) : !plainShape(edit));
  return (
    <dialog ref={ref} className="dvl" onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.nativeEvent.stopPropagation()} aria-label={title} onClose={() => props.onClose(photo?.id)} onCancel={(e) => (e.preventDefault(), close())}>
      <header>
        <button type="button" className="pill" disabled={Boolean(job)} onClick={close}>← กลับ</button>
        <h1>{title}</h1>
        {items.length > 1 && !job && (
          <div className="stp1">
            <button type="button" className="pill" aria-label="รูปก่อนหน้า" disabled={!at || (single && changed)} onClick={() => go(-1)}>←</button>
            <span>{num(at + 1)}/{num(items.length)}</span>
            <button type="button" className="pill" aria-label="รูปถัดไป" disabled={at >= items.length - 1 || (single && changed)} onClick={() => go(1)}>→</button>
          </div>
        )}
      </header>
      <div className="stg">
        {bad ? <p role="alert">{bad}</p> : !pic ? <p role="status">กำลังเปิดรูป</p> : <canvas ref={view} className={canMove ? "dragme" : undefined} onPointerDown={drag} role="img" aria-label="ตัวอย่างรูปที่กำลังแต่ง" />}
        {pic && !bad && <button type="button" className="bfr" aria-pressed={before} onClick={() => setBefore((b) => !b)}>{before ? "รูปเดิม" : "ดูก่อนแต่ง"}</button>}
        {canMove && tab === "ครอป" && <span className="tip">ลากรูปเพื่อจัดตำแหน่ง</span>}
      </div>
      <div className="pnl" {...(job && ({ inert: "" } as object))}>
        <div className="seg tbs" role="group" aria-label="เครื่องมือ">
          {TABS.filter((t) => single || t !== "ครอป").map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}{mark(t) && <i aria-label="ปรับแล้ว" />}</button>
          ))}
        </div>
        <div className="grp">
          <section className={tab === "โทน" ? "on" : undefined}>
            <h2>โทน</h2>
            <div className="tls">
              {TONES.map((t) => <Tile key={t.id} pic={pic} edit={{ ...PLAIN, tone: t.id }} label={t.id === "original" ? "ตามกล้อง" : t.label} on={!edit.lut && edit.tone === t.id} onPick={() => set({ tone: t.id, lut: "" })} />)}
              {mine.map((l) => <Tile key={l.id} pic={pic} edit={{ ...PLAIN, lut: l.id }} label={l.name} on={edit.lut === l.id} onPick={() => set({ lut: l.id, tone: "original" })} />)}
              {props.owner && !own && (
                <button type="button" className="tl1 add" onClick={() => notify(LUT_LOCKED)}>
                  <span className="pls">+</span>
                  <span>เพิ่ม LUT</span>
                </button>
              )}
              {props.owner && own && (
                <label className="tl1 add">
                  <span className="pls">+</span>
                  <span>เพิ่ม LUT</span>
                  <input type="file" multiple accept={matchMedia("(pointer: coarse)").matches ? undefined : ".cube"} onChange={(e) => void addLut(e)} />
                </label>
              )}
            </div>
            {edit.lut && slider("strength", "ความเข้ม LUT", { min: 0, rest: 100, text: String(edit.strength) })}
            {edit.lut && props.owner && <button type="button" className="lnk" onClick={() => void dropLut(edit.lut)}>ลบ LUT นี้</button>}
          </section>
          <section className={tab === "แสง" ? "on" : undefined}>
            <h2>แสง</h2>
            <Histogram bars={bars} />
            {slider("exposure", "ความสว่าง", { min: -2, max: 2, step: 0.05, text: sign(edit.exposure, 2) })}
            {LIGHT.map(([k, l]) => slider(k, l))}
          </section>
          <section className={tab === "สี" ? "on" : undefined}>
            <h2>สีและความคม</h2>
            {COLOUR.map(([k, l]) => slider(k, l))}
            {slider("sharpen", "ความคม", { min: 0, text: String(edit.sharpen) })}
            {card && ([["skin", "ผิวเนียน", 100, 10], ["softGlow", "ความนุ่ม", 40, 1]] as const).map(([k, l, max, step]) => (
              <Slider key={k} id={`dv-${k}`} label={l} value={lab[k]} min={0} max={max} step={step} rest={0} text={String(lab[k])} onChange={(v) => (setBefore(false), setLab((x) => ({ ...x, [k]: v })))} />
            ))}
          </section>
          {single && (
            <section className={tab === "ครอป" ? "on" : undefined}>
              <h2>ครอปและหมุน</h2>
              <div className="seg shp" role="group" aria-label="สัดส่วน">
                {SHAPES.map(([name, r]) => {
                  // 2:3 on a photo taken lying down means 3:2.
                  const v = r && r !== 1 ? (tall ? Math.min(r, 1 / r) : r === 16 / 9 ? r : Math.max(r, 1 / r)) : r;
                  const label = r === 0 || r === 1 ? name : name === "16:9" ? (tall ? "9:16" : name) : tall ? name : name.split(":").reverse().join(":");
                  return <button key={name} type="button" aria-pressed={Math.abs(edit.ratio - v) < 0.001} onClick={() => set({ ratio: v, x: 0, y: 0 })}>{label}</button>;
                })}
              </div>
              {slider("angle", "ตั้งตรง", { min: -15, max: 15, step: 0.1, text: `${sign(edit.angle, 1)}°` })}
              {slider("zoom", "ซูม", { min: 1, max: 3, step: 0.01, rest: 1, text: `${edit.zoom.toFixed(1)}×` })}
              <div className="ft2">
              <button type="button" className="pill" disabled={!edit.ratio || edit.ratio === 1} onClick={() => set({ ratio: 1 / edit.ratio, x: 0, y: 0 })}>{tall ? "กรอบแนวนอน" : "กรอบแนวตั้ง"}</button>
              <button type="button" className="pill" onClick={() => set({ turn: ((edit.turn + 1) % 4) as Edit["turn"], ratio: edit.ratio && edit.ratio !== 1 ? 1 / edit.ratio : edit.ratio, x: 0, y: 0 })}>หมุน 90°</button>
              </div>
            </section>
          )}
        </div>
      </div>
      <footer>
        {job ? (
          <>
            <div className="ux">
              <p><b>แต่งแล้ว {num(job.done)} จาก {num(job.total)} รูป</b><b>{pct}%</b></p>
              <div className="pb" role="progressbar" aria-label="ความคืบหน้าการแต่งรูป" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
              <p className="mute">อย่าเพิ่งปิดหน้านี้ รูปใหม่ยังเข้าตามปกติ</p>
            </div>
            <button type="button" className="pill" onClick={() => (halt.current = true)}>หยุด</button>
          </>
        ) : asking ? (
          <>
            <p><b>ยังไม่ได้บันทึก</b></p>
            <button type="button" className="pill" onClick={() => ref.current?.close()}>ออก ไม่บันทึก</button>
            <button type="button" className="go" onClick={() => setAsking(false)}>แต่งต่อ</button>
          </>
        ) : (
          <>
            {mode === "look" && Boolean(photo) && (
              <label className="sw"><input type="checkbox" checked={older} onChange={(e) => setOlder(e.target.checked)} />ใช้กับรูปที่ถ่ายไว้แล้วด้วย</label>
            )}
            {card && <p className="mute">ใช้กับทุกรูปบนการ์ด และการ์ดใบต่อไปด้วย</p>}
            <div className="ft2">
              <button type="button" className="pill" disabled={untouched} onClick={() => (set(PLAIN), setLab(DEFAULT_CLOUD_LAB))}>ล้างค่า</button>
              {mode !== "look" && !card && copied && !same(colourOf(edit), copied) && <button type="button" className="pill" onClick={() => set({ ...copied!, ...shapeOf(edit) })}>ใช้ค่าเหมือนรูปก่อน</button>}
            </div>
            <button type="button" className="go" disabled={busy || !pic || (mode === "look" ? !changed && !older : mode !== "many" && !changed)} onClick={() => void keep()}>
              {busy ? "กำลังบันทึก" : card ? "ใช้กับการ์ด" : mode === "look" ? "ใช้โทนนี้กับรูปใหม่" : mode === "many" ? `ใช้กับ ${num(items.length)} รูป` : "บันทึก"}
            </button>
          </>
        )}
      </footer>
    </dialog>
  );
}

/** The same tools for the photos of a card. Its own shape and place come from "จัดรูป", so nothing is cropped here. */
export function CardFine(props: { event: StudioEvent; items: Photo[]; owner: boolean; style: CardStyle; onUse: (part: Partial<CardStyle>) => void; onClose: () => void; notify: (m: string) => void }) {
  const { style } = props;
  const [card] = useState(() => ({ edit: { ...(style.fine ?? PLAIN), tone: style.fine?.lut ? "original" : style.tone }, lab: style.lab }));
  return createPortal(
    <Develop
      event={props.event}
      mode="card"
      items={props.items}
      owner={props.owner}
      card={{ ...card, onUse: (e, lab) => props.onUse({ tone: e.tone as CardStyle["tone"], fine: tidyFine(e), lab }) }}
      onClose={props.onClose}
      notify={props.notify}
    />,
    // Outside the card page, whose own rules for buttons and headings would reach in.
    document.querySelector(".fl") ?? document.body
  );
}
