import { useEffect, useRef, useState } from "react";
import { api, useLiveList, type Photo, type StudioEvent } from "../api";
import { clock } from "../when";
import { Qr } from "./parts";
import { albumLink } from "./Side";
import { count, isLegacy, isTimed, practised, type Work } from "./work";
import { daysUntil } from "../../lib/event-date";
import { num } from "./words";

/** About what one photo weighs after it has been made ready to send. */
const PHOTO = 1.3e6;
/** Seconds a guest may wait for a new photo. */
const SOON = 10;

/** Sends throwaway bytes for a few seconds and answers in photos per minute. */
async function measure(onStep: (n: number) => void): Promise<number> {
  const chunk = new Uint8Array(PHOTO);
  for (let i = 0; i < chunk.length; i += 65536) crypto.getRandomValues(chunk.subarray(i, Math.min(chunk.length, i + 65536)));
  const began = performance.now();
  let sent = 0;
  for (let i = 0; i < 5; i++) {
    const res = await fetch("/api/speed", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: chunk });
    if (!res.ok) throw new Error();
    sent++;
    onStep(sent);
    if (performance.now() - began > 15_000) break;
  }
  return Math.max(1, Math.round((sent / (performance.now() - began)) * 60_000));
}

/** The rehearsal: a real shot, the venue's line, and a guest's phone. Nothing is ticked on trust. */
export function Practice(props: { event: StudioEvent; work: Work | null; go: (page: string) => void; first: string; onHelp: () => void; onChanged: () => Promise<unknown>; notify: (m: string) => void }) {
  const { event, work, notify } = props;
  const [code, setCode] = useState("");
  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState("");
  const [clearing, setClearing] = useState<"" | "ask" | "busy">("");
  const p = work?.practice || {};
  const total = isLegacy(event) ? event.photoCount || 0 : count(work);
  const last = work?.counts.map((c) => c.last).sort().pop();
  const photos = useLiveList<Photo>(`/events/${event.id}/photos`, "photos");
  useEffect(() => {
    api(`/events/${event.id}/practice`, "POST", {}).then((d) => setCode(d.practice.code), (err) => notify((err as Error).message));
  }, [event.id]);
  // The phone is in the person's hand right now, so this page looks more often than the others.
  const look = useRef(props.onChanged);
  look.current = props.onChanged;
  const timed = isTimed(event);
  const held = !event.duties?.includes("backdrop") && !event.roamAuto;
  const ready = practised(event, work, total);
  const waiting = Boolean(work) && !(p.scan && total && (p.reach || !timed));
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => document.visibilityState === "visible" && void look.current(), 3000);
    return () => window.clearInterval(t);
  }, [waiting]);

  const test = async () => {
    setSlow("");
    setStep(0.5);
    try {
      const speed = await measure(setStep);
      await api(`/events/${event.id}/practice`, "POST", { done: "net", speed });
      await props.onChanged();
    } catch {
      setSlow("ส่งไม่ถึงระบบ ลองต่อเน็ตอื่น หรือเปิดฮอตสปอตจากมือถือ");
    } finally {
      setStep(0);
    }
  };
  const again = async () => {
    const d = await api(`/events/${event.id}/practice`, "POST", { again: true }).catch(() => null);
    if (d) setCode(d.practice.code);
    await props.onChanged();
  };
  const retime = async () => {
    await api(`/events/${event.id}/practice`, "POST", { again: "reach" }).catch((err) => notify((err as Error).message));
    await props.onChanged();
  };
  const days = daysUntil(event.dateText);
  const canClear = total > 0 && total <= 60 && photos.loaded && !photos.next && days !== null && days > 0;
  const clear = async () => {
    setClearing("busy");
    let left = 0;
    for (const x of photos.items) await api(`/photos/${x.id}`, "DELETE").catch(() => left++);
    setClearing("");
    notify(left ? `ลบไม่ได้ ${left} รูป ลองอีกครั้ง` : "ลบรูปทดสอบแล้ว");
    await Promise.all([photos.refresh(), props.onChanged()]);
  };
  const speed = p.speed || 0;
  const verdict = speed >= 30 ? ["ok", "เร็วพอสำหรับงานใหญ่"] : speed >= 8 ? ["ok", "ใช้ได้ รูปอาจตามมาช้าเล็กน้อยช่วงถ่ายรัว"] : ["bad", "ช้าไป ควรเตรียมเน็ตสำรอง เช่น ฮอตสปอตมือถือ"];
  return (
    <main className="prc">
      <div className="ch">
        <div>
          <h1>{ready ? "พร้อมออกงาน" : "ซ้อมก่อนวันงาน"}</h1>
          <p className="mute">{ready ? "ผ่านครบทุกข้อ วันงานทำเหมือนตอนซ้อมได้เลย" : "ใช้กล้องและเครื่องจริงของวันงาน ถ้าทำที่สถานที่จริงได้ยิ่งดี"}</p>
        </div>
        <button type="button" className="lnk" onClick={() => props.go("team")}>← ภาพรวม</button>
      </div>
      <ol className={timed ? "prs four" : "prs"}>
        <li className={total ? "box ok1" : "box"}>
          <h2><i className="no">{total ? "✓" : 1}</i>กล้อง</h2>
          {total ? (
            <>
              <p><b className="ok">รูปเข้าแล้ว</b> {last && `ล่าสุด ${clock(last)}`}</p>
              <div className="thm">{photos.items.slice(0, 3).map((x) => <img key={x.id} src={x.thumbUrl} alt="รูปทดสอบ" />)}</div>
            </>
          ) : (
            <>
              <p>ต่อกล้อง แล้วถ่าย 1 รูป</p>
              <p className="mute sm">เห็นรูปเมื่อไรข้อนี้ผ่านเอง</p>
            </>
          )}
          <button type="button" className={total ? "pill wide" : "go wide"} onClick={() => props.go(props.first)}>{total ? "ถ่ายเพิ่ม" : "ไปต่อกล้อง"}</button>
        </li>
        <li className={p.net ? "box ok1" : "box"}>
          <h2><i className="no">{p.net ? "✓" : 2}</i>เน็ต</h2>
          {step ? (
            <>
              <p role="status">กำลังวัดความเร็ว</p>
              <div className="pb"><i style={{ width: `${step * 20}%` }} /></div>
            </>
          ) : slow ? (
            <p className="bad" role="alert">{slow}</p>
          ) : p.net ? (
            <>
              <p><b className={verdict[0]}>ส่งได้ราว {num(speed)} รูปต่อนาที</b></p>
              <p className="mute sm">{verdict[1]}</p>
            </>
          ) : (
            <>
              <p>วัดว่าเน็ตนี้ส่งรูปทันไหม</p>
              <p className="mute sm">ใช้เวลาไม่ถึง 20 วินาที</p>
            </>
          )}
          <button type="button" className={p.net || !total ? "pill wide" : "go wide"} disabled={step > 0} onClick={() => void test()}>{p.net || slow ? "วัดอีกครั้ง" : "วัดเน็ต"}</button>
        </li>
        <li className={p.scan ? "box ok1" : "box"}>
          <h2><i className="no">{p.scan ? "✓" : 3}</i>แขกสแกน</h2>
          {p.scan ? (
            <p><b className="ok">มือถือเปิดอัลบั้มได้แล้ว</b> {clock(p.scan)}</p>
          ) : (
            <p>ปิด Wi-Fi ในมือถือ แล้วสแกน</p>
          )}
          {code && !p.scan ? <Qr text={`${albumLink(event.id)}?try=${code}&openExternalBrowser=1`} label="QR สำหรับซ้อม" /> : null}
          {p.scan ? <button type="button" className="pill wide" onClick={() => void again()}>ซ้อมใหม่ทั้งหมด</button> : <p className="mute sm" role="status">รอมือถือเปิดอัลบั้ม</p>}
        </li>
        {timed && (
          <li className={p.reach ? "box ok1" : "box"}>
            <h2><i className="no">{p.reach ? "✓" : 4}</i>จับเวลา</h2>
            {p.reach ? (
              <>
                <p role="status"><b className={p.reach <= SOON ? "ok" : "bad"}>ถึงหน้าแขกใน {num(Math.max(1, Math.round(p.reach)))} วินาที</b></p>
                <p className="mute sm">{p.reach <= SOON ? "เร็วดี แขกไม่ต้องรอ" : "ช้าไปหน่อย ลองเน็ตอื่น หรือฮอตสปอตมือถือ แล้ววัดอีกครั้ง"}</p>
              </>
            ) : p.scan ? (
              <>
                <p>{held ? "เปิดอัลบั้มบนมือถือค้างไว้ ถ่าย 1 รูป แล้วกดปล่อย" : "เปิดอัลบั้มบนมือถือค้างไว้ แล้วถ่าย 1 รูป"}</p>
                <p className="mute sm" role="status">{held ? "เริ่มนับตอนกดปล่อย" : "รอรูปใหม่ เวลาจะขึ้นที่นี่เอง"}</p>
              </>
            ) : (
              <p className="mute">ทำข้อ 3 ก่อน แล้วดูว่ารูปใหม่ไปถึงมือถือแขกในกี่วินาที</p>
            )}
            {p.reach ? (
              <button type="button" className="pill wide" onClick={() => void retime()}>วัดอีกครั้ง</button>
            ) : (
              <button type="button" className={p.scan && total ? "go wide" : "pill wide"} disabled={!p.scan} onClick={() => props.go(props.first)}>ไปหน้าถ่าย</button>
            )}
          </li>
        )}
      </ol>
      <div className="row prf">
        <button type="button" className="pill" onClick={props.onHelp}>ติดตรงไหน ขอความช่วยเหลือ</button>
        {canClear &&
          (clearing === "ask" ? (
            <>
              <span>ลบรูปทดสอบ {num(total)} รูป กู้คืนไม่ได้</span>
              <button type="button" className="pill dng" onClick={() => void clear()}>ลบ</button>
              <button type="button" className="pill" onClick={() => setClearing("")}>ไม่ลบ</button>
            </>
          ) : (
            <button type="button" className="lnk" disabled={clearing === "busy"} onClick={() => setClearing("ask")}>{clearing === "busy" ? "กำลังลบ" : `ลบรูปทดสอบ ${num(total)} รูป`}</button>
          ))}
      </div>
    </main>
  );
}
