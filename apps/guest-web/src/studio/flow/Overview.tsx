import { useEffect, useState } from "react";
import { daysUntil } from "../../lib/event-date";
import { thaiDate } from "../../lib/guest";
import { api, room, type Duty, type Photo, type StudioEvent } from "../api";
import { clock } from "../when";
import { copyText, lineShare, Qr, Sheet } from "./parts";
import { QrSide } from "./Side";
import { Develop, lookName } from "./Develop";
import { FaceBox } from "./FaceBox";
import { count, isLegacy, practised as rehearsed, type Work } from "./work";
import { standIn } from "../../lib/covers";
import { DUTY, dutiesOf, num, stageOf } from "./words";

export interface Todo {
  ok?: boolean;
  /** Good to have: never the next thing to do, and nothing waits for it. */
  free?: boolean;
  warn?: boolean;
  title: string;
  text: string;
  action: string;
  go: () => void;
}
const IDLE = 15 * 60_000;

/** One QR per duty: the photographer scans it, types a name and is in. */
export function InviteBox({ event, duty, onClose, notify }: { event: StudioEvent; duty: Duty; onClose: () => void; notify: (m: string) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const load = (fresh = false) =>
    api(`/events/${event.id}/crew`, "POST", { duty, fresh }).then(
      (d) => {
        setCode(d.code);
        if (fresh) notify("QR เดิมใช้ไม่ได้แล้ว");
      },
      (err) => setError((err as Error).message)
    );
  useEffect(() => void load(), []);
  const link = `${window.location.origin}/crew/${code}`;
  const name = DUTY[duty].name;
  return (
    <Sheet label={`เชิญช่าง ${name}`} onClose={onClose}>
      <div className="iv">
        <div className="tq">
          <b>เฉพาะทีมงาน</b>
          {code ? <Qr text={link} label="QR เชิญทีมงาน" /> : <div className="qr"><span className="qr0" /></div>}
        </div>
        <div className="stack">
          <h2>เชิญช่าง{duty === "roam" ? "" : " "}{name}</h2>
          <p>สแกนแล้วใส่ชื่อ เข้างานได้เลย ไม่ต้องสมัคร</p>
          <p className="mute sm">{duty === "roam" ? "ผู้ช่วยคัดรูปใช้ QR นี้ได้ด้วย " : ""}เห็นเฉพาะส่วนนี้ของงานนี้ ใช้ได้หลายคน</p>
          {error && <p className="bad" role="alert">{error}</p>}
          <a className="pill" aria-disabled={!code} href={code ? lineShare(`เชิญเข้าทีมงาน ${event.name} (${name})\n${link}`) : undefined} target="_blank" rel="noreferrer">ส่งลิงก์ทาง LINE</a>
          <button type="button" className="pill" disabled={!code} onClick={() => void copyText(link, notify)}>คัดลอกลิงก์</button>
          <button type="button" className="lnk" disabled={!code} onClick={() => void load(true)}>เปลี่ยน QR ใหม่ ให้อันเดิมใช้ไม่ได้</button>
          <button type="button" className="pill" onClick={onClose}>ปิด</button>
        </div>
      </div>
    </Sheet>
  );
}

const IDEAS = ["พิธีเช้า", "งานเย็น", "After-Party"];
const USUAL: Record<string, string> = { พิธีเช้า: "07:00", งานเย็น: "18:00", "After-Party": "21:00" };

/** Parts of the day by the clock: each photo files itself by when it was taken. */
function PartsBox({ event, onClose, onSaved, notify }: { event: StudioEvent; onClose: () => void; onSaved: () => Promise<void>; notify: (m: string) => void }) {
  const [parts, setParts] = useState(() => {
    const timed = Object.entries(event.folderTimes || {});
    // Parts added before times existed keep their names; a time is asked for each.
    return (timed.length ? timed : event.folders.map((f) => [f, USUAL[f] || ""])).map(([name, start]) => ({ name, start }));
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (i: number, p: Partial<(typeof parts)[number]>) => setParts((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/events/${event.id}/sections`, "POST", { action: "plan", parts });
      await onSaved();
      notify(parts.length ? "แบ่งช่วงแล้ว รูปเข้าช่วงเองตามเวลาที่ถ่าย" : "ไม่แบ่งช่วงแล้ว");
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <Sheet label="ช่วงของงาน" onClose={onClose}>
      <div className="stack">
        <h2>ช่วงของงาน</h2>
        <p className="mute">รูปเข้าช่วงเองตามเวลาที่ถ่าย แขกหารูปของตัวเองง่ายขึ้น</p>
        {parts.length ? (
          <div className="secs">
            {parts.map((p, i) => (
              <div key={i}>
                <input type="text" maxLength={24} aria-label={`ชื่อช่วงที่ ${i + 1}`} value={p.name} onChange={(e) => change(i, { name: e.target.value })} />
                <label>
                  <span>เริ่ม</span>
                  <input type="time" aria-label={`เวลาเริ่มช่วงที่ ${i + 1}`} value={p.start} onChange={(e) => change(i, { start: e.target.value })} />
                </label>
                <button type="button" className="pill" aria-label={`เอาช่วง ${p.name} ออก`} onClick={() => setParts((l) => l.filter((_, k) => k !== i))}>✕</button>
              </div>
            ))}
          </div>
        ) : (
          <p className="box">ยังไม่ได้แบ่ง แขกเห็นรูปรวมกันทั้งงาน</p>
        )}
        <div className="row">
          {IDEAS.filter((n) => !parts.some((p) => p.name === n)).map((n) => (
            <button key={n} type="button" className="pill" onClick={() => setParts((l) => [...l, { name: n, start: USUAL[n] }])}>+ {n}</button>
          ))}
          <button type="button" className="pill" onClick={() => setParts((l) => [...l, { name: "", start: "" }])}>+ ช่วงอื่น</button>
        </div>
        <p className="mute sm">ดูนาฬิกาในกล้องให้ตรงก่อนวันงาน</p>
        {error && <p className="bad" role="alert">{error}</p>}
        <button type="button" className="go wide" disabled={busy} onClick={() => void save()}>{busy ? "กำลังบันทึก" : "เสร็จแล้ว"}</button>
        <button type="button" className="pill wide" onClick={onClose}>ยกเลิก</button>
      </div>
    </Sheet>
  );
}

export function Overview(props: {
  event: StudioEvent;
  work: Work | null;
  cards: number;
  /** How far reading the faces has come, when the search is on. */
  faces: { done: number; total: number } | null;
  owner: boolean;
  cameraOn: Duty | "";
  go: (page: string) => void;
  onEdit: () => void;
  onSign: () => void;
  onPlans: () => void;
  onChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { event, work, owner, go, notify } = props;
  const duties = dutiesOf(event);
  const legacy = isLegacy(event);
  const [inviting, setInviting] = useState<Duty | null>(null);
  const [parts, setParts] = useState(false);
  const [facing, setFacing] = useState(false);
  const [person, setPerson] = useState<Work["people"][number] | null>(null);
  const total = legacy ? event.photoCount || 0 : count(work);
  const waiting = count(work, { duty: "roam", state: "wait" });
  const signKey = `phodee_sign_${event.id}`;
  const [signed, setSigned] = useState(() => localStorage.getItem(signKey) === "1");
  const sign = () => {
    localStorage.setItem(signKey, "1");
    setSigned(true);
    props.onSign();
  };
  /** The tone of new photos: first which part of the event, when there are two. */
  const [toning, setToning] = useState<"" | "ask" | { duty: "backdrop" | "roam"; items: Photo[] }>("");
  const openTone = async (duty: "backdrop" | "roam") => {
    // Tried on photos of this event when there are any, otherwise on a sample.
    const d = await api<{ photos: Photo[] }>(`/events/${event.id}/photos?duty=${duty}`).catch(() => ({ photos: [] }));
    setToning({ duty, items: d.photos });
  };
  const quota = room(event, event.photoCount || total);
  const today = stageOf(event) === "today";
  const past = ["wait", "sent"].includes(stageOf(event));
  const people = work?.people.filter((p) => !p.left) || [];

  const todo: Todo[] = [];
  const practised = rehearsed(event, work, total);
  const toned = legacy ? [] : duties.filter((d): d is "backdrop" | "roam" => d !== "booth");
  if (quota?.full) todo.push({ warn: true, title: `ครบ ${num(quota.base)} รูปฟรีแล้ว`, text: "รูปใหม่ยังไม่เข้าจนกว่าจะเปิดงานจริง", action: "ดูแพ็กเกจ", go: props.onPlans });
  if (today && work) {
    for (const x of people) {
      const at = x.lastAt ? Date.parse(x.lastAt) : 0;
      if (!at || Date.parse(work.at) - at > IDLE) {
        todo.push({ warn: true, title: at ? `${x.name} ไม่มีรูปใหม่ตั้งแต่ ${clock(at)}` : `${x.name} ยังไม่ส่งรูป`, text: `${DUTY[x.duty].name} ลองถามว่ากล้องยังต่ออยู่ไหม`, action: "ดู", go: () => setPerson(x) });
      }
    }
  }
  if (waiting) todo.push({ title: `คัดรูปบรรยากาศ ${num(waiting)} รูป`, text: "แขกยังไม่เห็นจนกว่าจะปล่อย", action: "ไปคัด", go: () => go("roam") });
  if (owner && !past) {
    const first = duties[0];
    todo.push({ ok: total > 0 || Boolean(props.cameraOn), title: "ต่อกล้อง หรือเชิญช่าง", text: "แต่ละส่วนมีช่างของตัวเองได้", action: first === "roam" ? "เปิด" : "ต่อกล้อง", go: () => go(first) });
    // Once the day has come and photos are in, the real work has shown that it all runs.
    if (practised || !(today && total)) todo.push({ ok: practised, title: "ซ้อมก่อนวันงาน", text: practised ? "กล้อง เน็ต และ QR ผ่านครบ" : "เช็กกล้อง เน็ต QR และเวลาที่รูปถึงแขก", action: "เริ่มซ้อม", go: () => go("practice") });
    if (toned.length) {
      const set = toned.filter((d) => event.looks?.[d]);
      const names = toned.map((d) => (toned.length > 1 ? `${DUTY[d].name}: ${lookName(event.looks?.[d])}` : lookName(event.looks?.[d])));
      todo.push({ free: true, ok: set.length === toned.length, title: "ตั้งโทนรูป", text: set.length ? names.join(" · ") : "รูปใหม่ได้โทนนี้เองทุกรูป ไม่ตั้งก็ได้", action: "เลือกโทน", go: () => (toned.length > 1 ? setToning("ask") : void openTone(toned[0])) });
    }
    todo.push({ ok: signed, title: "วางป้าย QR ที่หน้างาน", text: "พิมพ์ขนาด A5 หรือเปิดค้างไว้บน iPad", action: "ทำป้าย", go: sign });
  }
  if (owner) {
    const f = props.faces;
    const text = event.faces === 1 ? (f && f.done < f.total ? `เปิดอยู่ อ่านรูปแล้ว ${num(f.done)} จาก ${num(f.total)}` : "เปิดอยู่ แขกถ่ายหน้าตัวเองแล้วเห็นรูปของตัวเอง") : event.faces === 2 ? "ครบกำหนดแล้ว ตัวเลขใบหน้าถูกลบหมดแล้ว" : "แขกถ่ายหน้าตัวเองแล้วเห็นรูปของตัวเอง ไม่เปิดก็ได้";
    todo.push({ free: true, ok: event.faces === 1, title: "ค้นหารูปด้วยใบหน้า", text, action: event.faces === 1 ? "ดู" : "ตั้งค่า", go: () => setFacing(true) });
  }
  if (owner && (past || today || event.deliveredAt)) todo.push({ ok: Boolean(event.deliveredAt), title: "ส่งงานให้ลูกค้า", text: event.deliveredAt ? "ส่งลิงก์แล้ว" : "หลังจบงาน ส่งลิงก์เดียวได้ครบ", action: "เปิด", go: () => go("deliver") });
  const first = todo.findIndex((x) => !x.ok && !x.free);
  const last = (d: Duty) => {
    const at = work?.counts.filter((c) => legacy || c.duty === d).map((c) => c.last).sort().pop();
    return at ? ` · ล่าสุด ${clock(at)}` : "";
  };
  const cover = event.coverUrl || event.photoUrl || standIn(event.kind, true);
  const kick = async () => {
    if (!person) return;
    try {
      await api(`/events/${event.id}/crew`, "DELETE", { person: person.id });
      setPerson(null);
      notify(`เอา ${person.name} ออกแล้ว รูปที่ส่งมายังอยู่`);
      await props.onChanged();
    } catch (err) {
      notify((err as Error).message);
    }
  };
  return (
    <main className="tm ovw">
      <section>
        <div className="evi">
          <span className="pic"><img src={cover} alt="" /></span>
          <div>
            <b>{event.dateText || "ยังไม่ได้ใส่วันที่"}{event.kindName && ` · ${event.kindName}`}</b>
            <p className="mute sm">
              {event.expiresAt ? `อัลบั้มเก็บถึง ${thaiDate(event.expiresAt)}` : "เริ่มนับวันเก็บเมื่อมีรูปแรก"}
              {quota && !quota.full && <> · รูปฟรีใช้ไป {num(event.photoCount || total)} จาก {num(quota.base)}</>}
            </p>
          </div>
          {owner && (
            <div className="row">
              <button type="button" className="pill" onClick={() => setParts(true)}>ช่วงของงาน</button>
              <button type="button" className="pill" onClick={props.onEdit}>แก้ไขงาน</button>
            </div>
          )}
        </div>
        <h1>{total ? "สิ่งที่ต้องทำต่อ" : "เตรียมงาน"}</h1>
        {first < 0 ? (
          <p className="alld"><b className="ok">✓ ครบแล้ว ไม่มีอะไรค้าง</b></p>
        ) : (
          <ol className="todo">
            {todo.map((x, i) => (
              <li key={x.title} className={x.ok ? "dn1" : x.warn ? "wn1" : ""}>
                <i aria-hidden="true">{x.ok ? "✓" : x.warn ? "!" : ""}</i>
                <div>
                  <h3>{x.title}{x.free && !x.ok && <span className="mute"> ไม่บังคับ</span>}{x.ok && <span className="vh"> ทำแล้ว</span>}</h3>
                  <p className="mute sm">{x.text}</p>
                </div>
                <button type="button" className={x.ok ? "lnk" : i === first ? "go" : "pill"} onClick={x.go}>{x.ok ? "เปิดอีกครั้ง" : x.action}</button>
              </li>
            ))}
          </ol>
        )}
        <h2 className="th">ทีมของงานนี้</h2>
        <div className="tl">
          {duties.map((d) => {
            const mine = legacy ? total : count(work, { duty: d, by: "" });
            const team = people.filter((x) => x.duty === d);
            const all = legacy ? total : count(work, { duty: d });
            return (
              <div key={d} className="crew">
                <div className="pic"><img src={`/demo-photos/thumbs/${DUTY[d].pic}.jpg`} alt="" /></div>
                <div>
                  <h3>{DUTY[d].title}</h3>
                  {!all && !team.length && props.cameraOn !== d ? (
                    <p className="mute sm">ยังไม่มีช่าง ถ่ายเองหรือเชิญก็ได้</p>
                  ) : (
                    <>
                      <p className="mute sm">{num(all)} รูป{last(d)}{d === "booth" && props.cards > 0 && ` · การ์ด ${num(props.cards)} ใบ`}</p>
                      <div className="ps">
                        {(mine > 0 || props.cameraOn === d) && team.length > 0 && <span><span className={props.cameraOn === d ? "dot" : "dot off0"}>คุณ</span> <span className="mute">{num(mine)} รูป</span></span>}
                        {team.map((x) => (
                          <button key={x.id} type="button" onClick={() => setPerson(x)}>
                            <span className={x.photos ? "dot" : "dot off0"}>{x.name}</span> <span className="mute">{num(x.photos)} รูป</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div className="row">
                  {/* Parties go past midnight: someone may still have to join then. */}
                  {owner && !legacy && (!past || daysUntil(event.dateText) === -1) && <button type="button" className="pill" onClick={() => setInviting(d)}>เชิญช่าง</button>}
                  <button type="button" className="pill" onClick={() => go(d)}>เปิด</button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <QrSide event={event} line="QR เดียวทั้งงาน" onFull={() => {}} onSign={sign} />
      {toning === "ask" && (
        <Sheet label="ตั้งโทนรูป" onClose={() => setToning("")}>
          <div className="stack">
            <h2>ตั้งโทนของส่วนไหน</h2>
            {toned.map((d) => <button key={d} type="button" className="pill wide" onClick={() => void openTone(d)}>{DUTY[d].name}: {lookName(event.looks?.[d])}</button>)}
            <button type="button" className="lnk" onClick={() => setToning("")}>ปิด</button>
          </div>
        </Sheet>
      )}
      {typeof toning === "object" && (
        <Develop event={event} mode="look" duty={toning.duty} items={toning.items} owner={owner} onChanged={props.onChanged} onEventChanged={props.onChanged} onClose={() => setToning("")} notify={notify} />
      )}
      {inviting && <InviteBox event={event} duty={inviting} onClose={() => (setInviting(null), void props.onChanged())} notify={notify} />}
      {facing && (
        <FaceBox
          event={event}
          faces={props.faces}
          onPlans={props.onPlans}
          onSign={sign}
          onChanged={async () => {
            // The sign says something new now: it has to be made again.
            localStorage.removeItem(signKey);
            setSigned(false);
            await props.onChanged();
          }}
          onClose={() => setFacing(false)}
          notify={notify}
        />
      )}
      {parts && <PartsBox event={event} onClose={() => setParts(false)} onSaved={props.onChanged} notify={notify} />}
      {person && (
        <Sheet label={person.name} onClose={() => setPerson(null)}>
          <div className="stack">
            <h2>{person.name}</h2>
            <p>{DUTY[person.duty].title} · {num(person.photos)} รูป{person.lastAt && ` · ล่าสุด ${clock(person.lastAt)}`}</p>
            <p className="mute">รูปไม่ขึ้น ให้ช่างดูว่าหน้า Phodee ยังเปิดอยู่ และเครื่องมีเน็ต</p>
            {owner && <button type="button" className="pill wide dng" onClick={() => void kick()}>เอาออกจากงาน</button>}
            {owner && <p className="mute sm">รูปที่ส่งมาแล้วยังอยู่ QR เชิญของส่วนนี้จะเปลี่ยนใหม่</p>}
            <button type="button" className="pill wide" onClick={() => setPerson(null)}>ปิด</button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
