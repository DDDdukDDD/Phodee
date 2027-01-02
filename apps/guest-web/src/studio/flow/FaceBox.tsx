import { useState } from "react";
import { KEEP_DAYS } from "../../lib/faces";
import { thaiDate } from "../../lib/guest";
import { FACES_LOCKED, hasFaces } from "../../lib/prices";
import { api, type StudioEvent } from "../api";
import { Sheet } from "./parts";
import { num } from "./words";

/** The switch for finding photos by face: what guests get, what the photographer must do, and how to end it. */
export function FaceBox(props: { event: StudioEvent; faces: { done: number; total: number } | null; onPlans: () => void; onSign: () => void; onChanged: () => Promise<void>; onClose: () => void; notify: (m: string) => void }) {
  const { event, faces } = props;
  const on = event.faces === 1;
  const [told, setTold] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = async (to: boolean) => {
    setBusy(true);
    setError("");
    try {
      await api(`/events/${event.id}/faces`, "PUT", { on: to, told });
      await props.onChanged();
      props.notify(to ? "เปิดแล้ว ทำป้าย QR ใหม่ก่อนวันงาน" : "ปิดแล้ว และลบตัวเลขใบหน้าทั้งหมดแล้ว");
      setSure(false);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  return (
    <Sheet label="ค้นหารูปด้วยใบหน้า" onClose={props.onClose}>
      <div className="stack">
        <h2>ค้นหารูปด้วยใบหน้า</h2>
        {on ? (
          <>
            <p>เปิดอยู่ แขกเปิดอัลบั้ม แล้วกด “ค้นหารูปของฉัน”</p>
            {faces && faces.total > 0 && (
              <div className="box">
                <p role="status"><b>{faces.done < faces.total ? `อ่านรูปแล้ว ${num(faces.done)} จาก ${num(faces.total)}` : `อ่านครบ ${num(faces.total)} รูปแล้ว`}</b></p>
                <p className="mute sm">{faces.done < faces.total ? "เปิด Studio ค้างไว้ รูปถึงแขกก่อนเสมอ แล้วค่อยอ่านทีหลัง" : "รูปใหม่จะอ่านต่อให้เอง"}</p>
              </div>
            )}
            {event.facesUntil && <p className="mute sm">ตัวเลขใบหน้าลบเองวันที่ {thaiDate(event.facesUntil)} ถ้ามีรูปใหม่จะนับต่อจากรูปสุดท้าย</p>}
            <button type="button" className="go wide" onClick={() => (props.onClose(), props.onSign())}>ทำป้าย QR ที่มีข้อความแจ้งแขก</button>
            <button type="button" className="pill wide" disabled={busy} onClick={() => (sure ? void set(false) : setSure(true))}>{sure ? "ยืนยัน ปิดและลบทั้งหมด" : "ปิดการค้นหา และลบตัวเลขใบหน้า"}</button>
          </>
        ) : (
          <>
            <p>แขกถ่ายหน้าตัวเอง 1 รูป แล้วเห็นรูปที่มีตัวเอง ไม่ต้องไล่หาทั้งอัลบั้ม</p>
            <ul className="chk box">
              <li>ระบบจำใบหน้าเป็นตัวเลข ไม่มีชื่อ และลบเองใน {KEEP_DAYS} วันหลังรูปสุดท้าย</li>
              <li>แขกที่ไม่อยากให้ค้นหา กดเอาหน้าตัวเองออกได้ในอัลบั้ม</li>
              <li>เปิด Studio ในคอมไว้ ระบบจะอ่านรูปให้หลังรูปถึงแขกแล้ว</li>
            </ul>
            {hasFaces(event.plan) ? (
              <>
                <label className="fbx">
                  <input type="checkbox" checked={told} onChange={(e) => setTold(e.target.checked)} />
                  <span>คุยกับเจ้าของงานแล้ว และจะวางป้าย QR ที่มีข้อความแจ้งแขก</span>
                </label>
                <button type="button" className="go wide" disabled={!told || busy} onClick={() => void set(true)}>{busy ? "กำลังเปิด" : "เปิดใช้ในงานนี้"}</button>
              </>
            ) : (
              <>
                <p>{FACES_LOCKED}</p>
                <button type="button" className="go wide" onClick={props.onPlans}>ดูแพ็กเกจ</button>
              </>
            )}
          </>
        )}
        {error && <p className="bad" role="alert">{error}</p>}
        <button type="button" className="pill wide" onClick={props.onClose}>ปิดหน้านี้</button>
      </div>
    </Sheet>
  );
}
