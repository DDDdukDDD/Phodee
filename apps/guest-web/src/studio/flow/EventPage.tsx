import { useEffect, useRef, useState } from "react";
import { Cover, COVER, linesOf } from "../../Cover";
import { UNNAMED } from "../../lib/unnamed";
import { coverFor, coverPic, COVERS, type CoverId } from "../../lib/covers";
import { resizeImageForCloud } from "../../lib/canvasComposer";
import { api, EVENT_KINDS, type CoverText, type Duty, type EventKind, type StudioEvent } from "../api";
import { Sheet } from "./parts";
import { dayOf, DUTY, dutiesOf, isoDate, small, thai } from "./words";

const KINDS: [EventKind, string][] = EVENT_KINDS.filter(([k]) => k !== "restaurant").map(([k, n]) => [k, k === "school" ? "รับปริญญา" : k === "other" ? "อื่นๆ" : n]);
const FACES: [CoverText["font"], string, string][] = [
  ["plain", "f-sans", "เรียบ"],
  ["hand", "f-script", "ลายมือ"],
  ["grand", "f-display", "หรูหรา"],
  ["classic", "f-serif", "คลาสสิก"],
  ["cute", "f-mali", "น่ารัก"],
];
const INKS = [
  ["#ffffff", "ขาว"],
  ["#fbe6c2", "ครีม"],
  ["#efc665", "ทอง"],
  ["#f8c3cd", "ชมพู"],
  ["#bfe0f7", "ฟ้า"],
  ["#14283c", "กรมท่า"],
];

/** A line typed straight onto the cover. The browser owns the text while it is being typed. */
function Line({ value, onType, className, label, hint }: { value: string; onType: (t: string) => void; className: string; label: string; hint: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (document.activeElement !== el && el.textContent !== value) el.textContent = value;
  }, [value]);
  return (
    <p
      ref={ref}
      className={className}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      spellCheck={false}
      data-ph={hint}
      onInput={(e) => onType((e.currentTarget.textContent || "").slice(0, 60))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s+/g, " "));
      }}
    />
  );
}

/** Making an event, and changing one. The cover beside the form is the guests' own. */
export function EventPage(props: {
  event: StudioEvent | null;
  /** Duties that already have photos cannot be taken away. */
  busyDuties: Duty[];
  onBack: () => void;
  onSaved: (e: StudioEvent, isNew: boolean) => Promise<void>;
  onDeleted: () => Promise<void>;
  /** Card frame, logo and colour of the event. */
  onMore: () => void;
  notify: (m: string) => void;
}) {
  const { event, notify } = props;
  const [name, setName] = useState(event && event.name !== UNNAMED ? event.name : "");
  const [date, setDate] = useState(event ? isoDate(event.dateText) : dayOf(Date.now()));
  const [kind, setKind] = useState<EventKind>(event?.kind || "wedding");
  const [kindName, setKindName] = useState(event?.kindName || "");
  const [duties, setDuties] = useState<Duty[]>(event ? dutiesOf(event) : []);
  const dateText = thai(date) || (event && !isoDate(event.dateText) ? event.dateText : "");
  const [look, setLook] = useState<CoverText>(event?.coverText || COVER);
  // Until somebody types on the cover, it says the event's name and day.
  const [big0, small0] = linesOf(event?.coverText?.words || "");
  const own = Boolean(event?.coverText);
  const [big, setBig] = useState<string | null>(own && big0 !== event!.name ? big0 : null);
  const [little, setLittle] = useState<string | null>(own && small0 !== event!.dateText ? small0 : null);
  const words = `${big ?? name.trim()}\n${little ?? dateText}`;
  const [file, setFile] = useState<Blob | null>(null);
  const [pic, setPic] = useState(event?.coverUrl || "");
  /** One of Phodee's own covers, picked by hand. Without any pick one that suits the kind of work stands in, until the first photo. */
  const [ours, setOurs] = useState<CoverId | "">("");
  const first = event?.photoFullUrl || "";
  const shown = pic || first || coverPic(coverFor(kind));
  const lit = ours || (pic || first ? "" : coverFor(kind));
  const [tools, setTools] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const kept = useRef("");
  useEffect(() => () => URL.revokeObjectURL(kept.current), []);

  const asked = useRef(0);
  const pickOurs = async (id: CoverId) => {
    const turn = ++asked.current;
    try {
      const r = await fetch(coverPic(id));
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      if (turn === asked.current) await pickCover(new File([blob], `${id}.webp`, { type: "image/webp" }), id);
    } catch {
      setError("เปิดรูปนี้ไม่ได้ ตรวจเน็ตแล้วลองใหม่");
    }
  };
  const pickCover = async (f?: File, id: CoverId | "" = "") => {
    if (!f) return;
    if (!id) asked.current++;
    try {
      const r = await resizeImageForCloud(f, 2000, 0.88);
      URL.revokeObjectURL(kept.current);
      kept.current = URL.createObjectURL(r.fullBlob);
      setFile(r.fullBlob);
      setPic(kept.current);
      setOurs(id);
      setError("");
    } catch {
      setError("เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG");
    }
  };

  // Words are dragged with a finger or the mouse, or moved with the arrow keys.
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; on: boolean } | null>(null);
  const [moving, setMoving] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const box = () => stage.current!.querySelector<HTMLElement>(".cvr")!;
  const put = (x: number, y: number) => setLook((l) => ({ ...l, x: Math.abs(x - 50) < 2.5 ? 50 : Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) }));
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    const el = e.currentTarget;
    const typing = document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable && el.contains(document.activeElement);
    if (typing && !(e.target as Element).closest(".mv")) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: parseFloat(el.style.left), top: parseFloat(el.style.top), on: false };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.on) {
        if (Math.hypot(dx, dy) < 6) return;
        d.on = true;
        (document.activeElement as HTMLElement | null)?.blur();
        setMoving(true);
      }
      window.getSelection()?.removeAllRanges();
      const c = box();
      const zoom = c.getBoundingClientRect().width / c.offsetWidth || 1; // big screens are drawn larger; the pointer is not
      put(((d.left + dx / zoom) / c.clientWidth) * 100, ((d.top + dy / zoom) / c.clientHeight) * 100);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== drag.current?.id) return;
      drag.current = null;
      setMoving(false);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
    };
  }, []);

  const flip = (d: Duty) => {
    if (duties.includes(d) && props.busyDuties.includes(d)) return notify(`${DUTY[d].name} มีรูปแล้ว เอาออกไม่ได้`);
    setDuties((l) => (l.includes(d) ? l.filter((x) => x !== d) : (Object.keys(DUTY) as Duty[]).filter((x) => x === d || l.includes(x))));
  };

  const save = async () => {
    const called = name.trim() || (event?.name ?? "");
    if (!called) {
      setError("ใส่ชื่องานก่อน");
      document.getElementById("event-name")?.focus();
      return;
    }
    setBusy(true);
    setError("");
    const legacy = event && !event.duties?.length;
    const same = legacy && dutiesOf(event).join() === duties.join();
    const body: Record<string, unknown> = {
      name: called,
      dateText,
      kind,
      kindName: kind === "other" ? kindName.trim() : "",
      coverText: { ...look, words },
      ...(!same && { duties }),
      // The words on the cards follow the event unless they were written separately.
      ...(!event || !event.title || event.title === event.name ? { title: called } : {}),
      ...(!event || event.subtitle === event.dateText ? { subtitle: dateText } : {}),
      ...(!event && { templateId: "arch-strip", footerText: "ขอบคุณที่มาร่วมงาน" }),
    };
    try {
      const d = event ? await api(`/events/${event.id}`, "PATCH", body) : await api("/events", "POST", body);
      if (file) {
        const fd = new FormData();
        fd.append("file", file, "cover.jpg");
        await api(`/events/${d.event.id}/cover`, "POST", fd).catch(() => notify("บันทึกงานแล้ว แต่รูปปกยังไม่ขึ้น เปิดแก้ไขงานเพื่อใส่ใหม่"));
      }
      await props.onSaved(d.event, !event);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/events/${event!.id}`, "DELETE");
      await props.onDeleted();
    } catch (err) {
      setRemoving(false);
      setBusy(false);
      setError((err as Error).message);
    }
  };

  const part = (p: Partial<CoverText>) => setLook((l) => ({ ...l, ...p }));
  return (
    <main className="new">
      <button type="button" className="back bk" onClick={props.onBack}>{event ? "← กลับโดยไม่บันทึก" : "← งานทั้งหมด"}</button>
      <section className="nf">
        <h1>{event ? "แก้ไขงาน" : "ประเภทงาน"}</h1>
        <div className="row kd2" role="group" aria-label="ประเภทงาน">
          {KINDS.map(([k, n]) => (
            <button key={k} type="button" className="pill" aria-pressed={kind === k} onClick={() => setKind(k)}>{n}</button>
          ))}
          {kind === "other" && (
            <input className="kdn" type="text" maxLength={40} aria-label="ระบุประเภทงาน" placeholder="ระบุประเภทงาน เช่น งานบวช" autoFocus={!event} value={kindName} onChange={(e) => setKindName(e.target.value)} />
          )}
        </div>
        <div className="nd">
          <label className="f">
            ชื่องาน
            <input id="event-name" type="text" maxLength={60} placeholder="เช่น มิ้นท์ & ต้น" value={name} aria-invalid={error && !name.trim() ? true : undefined} onChange={(e) => (setName(e.target.value), setError(""))} />
          </label>
          <label className="f">
            วันที่
            <span className="dd">
              <span>{dateText || "เลือกวันที่"}</span>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></svg>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                onClick={(e) => {
                  // The whole box opens the calendar, not only its small icon.
                  try {
                    e.currentTarget.showPicker();
                  } catch {}
                }}
              />
            </span>
          </label>
        </div>
        <div>
          <h2>ประเภทงานถ่าย <span className="mute sm" style={{ fontWeight: 400 }}>เลือกได้มากกว่า 1 อย่าง</span></h2>
          <div className="dl">
            {(Object.keys(DUTY) as Duty[]).map((d) => (
              <button key={d} type="button" className="dt2" aria-pressed={duties.includes(d)} aria-disabled={duties.includes(d) && props.busyDuties.includes(d) ? true : undefined} onClick={() => flip(d)}>
                <span className="pic"><img src={small(DUTY[d].pic)} alt="" /></span>
                <span>
                  <b>{DUTY[d].title}</b>
                  <span className="mute">{DUTY[d].text}</span>
                </span>
                <i aria-hidden="true">✓</i>
              </button>
            ))}
          </div>
        </div>
        {event && <button type="button" className="lnk jsl" onClick={props.onMore}>แบบการ์ด โลโก้ และสีประจำงาน</button>}
      </section>
      <section className="cs">
        <div ref={stage} className="cvw">
          <Cover src={shown} look={{ ...look, words }} className={`${moving ? "moving" : ""} ${moving && look.x === 50 ? "mid" : ""}`}>
            <div className="ct2" onPointerDown={down}>
              <button
                type="button"
                className="mv"
                aria-label="ย้ายข้อความ ลาก หรือกดลูกศรบนแป้นพิมพ์"
                onKeyDown={(e) => {
                  const by = ({ ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] } as Record<string, number[]>)[e.key];
                  if (!by) return;
                  e.preventDefault();
                  put(look.x + by[0], look.y + by[1]);
                }}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></svg>
              </button>
              <Line className="t1" value={big ?? name.trim()} onType={setBig} label="ข้อความบนปก" hint="พิมพ์ข้อความบนปก" />
              <Line className="t2" value={little ?? dateText} onType={setLittle} label="ข้อความบรรทัดเล็กบนปก" hint="บรรทัดเล็ก" />
            </div>
            <label className="pick">
              {pic && !ours ? "เปลี่ยนรูป" : "ใส่รูปของคุณ"}
              <input type="file" accept="image/*" onChange={(e) => (void pickCover(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
          </Cover>
        </div>
        <div className="cvx">
          <div role="group" aria-label="รูปปกจากระบบ">
            {COVERS.map(([id, n]) => (
              <button key={id} type="button" aria-label={n} title={n} aria-pressed={lit === id} onClick={() => void pickOurs(id)}><img src={coverPic(id, true)} alt="" /></button>
            ))}
          </div>
          {!pic && !first && <p className="mute sm">ยังไม่มีรูปก็ใช้ปกนี้ไปก่อน รูปแรกของงานจะขึ้นแทนเอง</p>}
        </div>
        <button type="button" className="pill wide cvb" aria-expanded={tools} onClick={() => setTools(!tools)}>{tools ? "ซ่อนเครื่องมือแต่งปก" : "แต่งข้อความบนปก"}</button>
        <div className={`cvt ${tools ? "on" : ""}`}>
          <p className="mute sm">ลากข้อความไปวางตรงไหนก็ได้ แตะเพื่อพิมพ์</p>
          <div className="ctl">
            <div className="seg fnt" role="group" aria-label="แบบตัวอักษร">
              {FACES.map(([k, c, n]) => (
                <button key={k} type="button" className={c} aria-pressed={look.font === k} onClick={() => part({ font: k })}>{n}</button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="ขนาดตัวอักษร">
              <button type="button" aria-label="ลดขนาด" disabled={look.size <= 0.6} onClick={() => part({ size: Math.max(0.6, +(look.size - 0.1).toFixed(1)) })}><span style={{ fontSize: 14 }}>ก</span>−</button>
              <button type="button" aria-label="เพิ่มขนาด" disabled={look.size >= 2} onClick={() => part({ size: Math.min(2, +(look.size + 0.1).toFixed(1)) })}><span style={{ fontSize: 19 }}>ก</span>+</button>
            </div>
          </div>
          <div className="ir">
            <div className="inks" role="group" aria-label="สีตัวอักษร">
              {INKS.map(([c, n]) => (
                <button key={c} type="button" aria-label={`สี${n}`} title={n} aria-pressed={look.color === c} onClick={() => part({ color: c })}><i style={{ background: c }} /></button>
              ))}
              <label className="own" title="เลือกสีเอง">
                <i className={INKS.some(([c]) => c === look.color) ? "" : "on"} />
                <input type="color" aria-label="เลือกสีเอง" value={look.color} onChange={(e) => part({ color: e.target.value })} />
              </label>
            </div>
            {shown && (
              <label className="sl">
                เลื่อนรูป
                <input type="range" min={0} max={100} value={look.shift} aria-label="เลื่อนรูปขึ้นลง" onChange={(e) => part({ shift: Number(e.target.value) })} />
              </label>
            )}
          </div>
        </div>
        {error && <p className="err" style={{ margin: 0 }} role="alert">{error}</p>}
        <button type="button" className="go wide mkb" disabled={busy || !duties.length} onClick={() => void save()}>{!duties.length ? "เลือกประเภทงานก่อน" : busy ? "กำลังบันทึก" : event ? "บันทึก" : "สร้างงาน"}</button>
        {event && (
          <div className="edl">
            <button type="button" className="lnk" onClick={() => setRemoving(true)}>ลบงานนี้</button>
          </div>
        )}
      </section>
      {removing && (
        <Sheet label="ลบงานนี้" onClose={() => setRemoving(false)}>
          <div className="stack">
            <h2>ลบงาน {event!.name}</h2>
            <p>รูป การ์ด และอัลบั้มที่แขกเปิดอยู่จะถูกลบทั้งหมด กู้คืนไม่ได้</p>
            <button type="button" className="go wide" onClick={() => setRemoving(false)}>ไม่ลบ</button>
            <button type="button" className="pill wide dng" disabled={busy} onClick={() => void remove()}>{busy ? "กำลังลบ" : "ลบถาวร"}</button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
