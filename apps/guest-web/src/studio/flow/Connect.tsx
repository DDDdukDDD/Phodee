import { useEffect, useState } from "react";
import { api, type Duty, type StudioEvent } from "../api";
import { AddPhotos, handheld } from "../AddPhotos";
import { canWatch, type CameraFolder } from "../CameraFolder";
import type { Uploads } from "../useUpload";
import { Qr } from "./parts";
import { DUTY } from "./words";

/** Checked against each maker's own guide, December 2026. Where none says which folder is used, the program is asked instead. */
export const BRANDS = [
  { id: "canon", name: "Canon", app: "EOS Utility", before: "เปิดกล้อง แล้วเลือกถ่ายผ่านคอม (Remote Shooting)", where: "ดูที่ Preferences หัวข้อ Destination Folder", note: "" },
  { id: "nikon", name: "Nikon", app: "NX Tether", before: "ช่อง Destination เลือก Computer + Card", where: "ปกติอยู่ใน Pictures ของคอม ดูชื่อโฟลเดอร์ได้ในโปรแกรม", note: "" },
  { id: "sony", name: "Sony", app: "Imaging Edge Desktop (Remote)", before: "ในกล้อง ตั้งที่เก็บรูปเป็น PC+Camera", where: "ดูช่องที่เก็บรูปในหน้าต่าง Remote", note: "ตั้ง PC+Camera แล้วต้องมีการ์ดในกล้อง ไม่อย่างนั้นกดชัตเตอร์ไม่ได้" },
  { id: "fuji", name: "Fujifilm", app: "X Acquire", before: "ในกล้อง เลือกโหมดถ่ายต่อคอมแบบ FIXED", where: "คลิกไอคอน X Acquire ข้างนาฬิกาของคอม ดูโฟลเดอร์ที่ตั้งไว้", note: "โหมด AUTO ถ้าสายหลุดกลางทาง รูปที่ยังส่งไม่ครบอาจหาย" },
  { id: "other", name: "ยี่ห้ออื่น", app: "โปรแกรมต่อกล้องของยี่ห้อนั้น หรือ Lightroom", before: "ตั้งให้เก็บรูปลงคอมทุกครั้งที่ถ่าย", where: "ดูในโปรแกรมว่าเก็บรูปที่โฟลเดอร์ไหน", note: "" },
] as const;
const BRAND = "phodee_brand";

function PhoneCode({ eventId, duty }: { eventId: string; duty: Duty }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const make = () => {
    setError("");
    api("/phone-link", "POST", { eventId }).then(
      (d) => setCode(d.code),
      (err) => setError((err as Error).message)
    );
  };
  useEffect(make, [eventId]);
  // Good for five minutes; a new one is made before anybody meets an old one.
  useEffect(() => {
    const t = window.setInterval(make, 4.5 * 60_000);
    return () => window.clearInterval(t);
  }, [eventId]);
  if (error) return <button type="button" className="pill" onClick={make}>ขอ QR ใหม่</button>;
  return code ? <Qr text={`${window.location.origin}/phone#${code}.${duty}`} label="QR สำหรับเครื่องที่จะใช้ถ่าย" /> : <div className="qr"><span className="qr0" /></div>;
}

/** How to get pictures from a camera into this duty. One brand at a time, so nobody reads what is not theirs. */
export function Connect(props: { event: StudioEvent; duty: Duty; camera: CameraFolder; uploads: Uploads; member: boolean; onCancel?: () => void; onInvite?: () => void; onSkip?: () => void; onHelp: () => void }) {
  const { duty, camera, member } = props;
  const [brand, setBrand] = useState<(typeof BRANDS)[number]["id"] | "">(() => {
    try {
      return (localStorage.getItem(BRAND) as "canon") || "";
    } catch {
      return "";
    }
  });
  const b = BRANDS.find((x) => x.id === brand);
  const pick = (id: typeof brand) => {
    setBrand(id);
    try {
      localStorage.setItem(BRAND, id);
    } catch {}
  };
  const hand = handheld();
  return (
    <main className="cn">
      <div className="ch">
        <h1>
          ใช้อะไรถ่าย{duty === "roam" ? "" : " "}
          {DUTY[duty].name}
        </h1>
        {props.onCancel && !camera.on && <button type="button" className="lnk" onClick={props.onCancel}>ปิดหน้านี้</button>}
      </div>
      {camera.trouble && <p className="warnb" role="status">{camera.trouble}</p>}
      {camera.on && (
        <div className="again box">
          <div>
            <b className="dot">กล้องต่ออยู่ โฟลเดอร์ {camera.on.name}</b>
            <p className="mute sm">ถ้ารูปไม่เข้า เลือกโฟลเดอร์ใหม่ในข้อ 3 ได้เลย</p>
          </div>
          {props.onCancel && <button type="button" className="go" onClick={props.onCancel}>ใช้โฟลเดอร์นี้ต่อ</button>}
        </div>
      )}
      {camera.before && (
        <div className="again box">
          <div>
            <b>โฟลเดอร์เดิม {camera.before}</b>
            <p className="mute sm">กดครั้งเดียว แล้วเลือก “อนุญาต”</p>
          </div>
          <button type="button" className="go" onClick={() => void camera.resume()}>ต่อกล้องอีกครั้ง</button>
        </div>
      )}
      <div className={hand ? "cc hand" : "cc"}>
        {hand ? (
          <>
            <section className="box">
              <h2>เครื่องนี้</h2>
              <p className="mute">{duty === "roam" ? "ถ่ายด้วยกล้องของเครื่อง รูปเข้างานเอง" : "ถ่ายด้วยกล้องของเครื่อง หรือเลือกรูปที่โอนมาแล้ว"}</p>
              <AddPhotos uploads={props.uploads} camera className="go wide">ถ่ายด้วยเครื่องนี้</AddPhotos>
              <AddPhotos uploads={props.uploads} className="pill wide">เลือกจากแกลเลอรี</AddPhotos>
            </section>
            <section className="box">
              <h2>กล้องที่ต่อกับคอม</h2>
              <p className="mute">เปิดงานนี้บนคอม แล้วกดต่อกล้องที่นั่น</p>
            </section>
          </>
        ) : (
          <>
            <section className="box gb2">
              <div className="brh">
                <h2>กล้องยี่ห้ออะไร</h2>
                <div className="seg" role="group" aria-label="ยี่ห้อกล้อง">
                  {BRANDS.map((x) => (
                    <button key={x.id} type="button" aria-pressed={brand === x.id} onClick={() => pick(x.id)}>{x.name}</button>
                  ))}
                </div>
              </div>
              {!canWatch ? (
                <p className="warnb">เบราว์เซอร์นี้ต่อกล้องไม่ได้ เปิดหน้านี้ใน Chrome หรือ Edge บนคอม ระหว่างนี้เลือกรูปจากเครื่องได้</p>
              ) : b ? (
                <ol className="stp">
                  <li>
                    <i className="no">1</i>
                    <div>
                      <h3>เสียบสาย USB แล้วเปิด {b.app}</h3>
                      <p className="mute">{b.before}</p>
                    </div>
                  </li>
                  <li>
                    <i className="no">2</i>
                    <div>
                      <h3>ถ่าย 1 รูป แล้วดูว่ารูปไปอยู่โฟลเดอร์ไหน</h3>
                      <p className="mute">{b.where}</p>
                    </div>
                  </li>
                  <li>
                    <i className="no">3</i>
                    <div>
                      <button type="button" className="go" disabled={Boolean(camera.opening)} onClick={() => void camera.pick()}>
                        {camera.opening ? "กำลังเปิดโฟลเดอร์" : "เลือกโฟลเดอร์นั้น"}
                      </button>
                      <p className="mute">ทำครั้งแรกครั้งเดียว รูปเก่าในโฟลเดอร์จะไม่ถูกส่ง</p>
                    </div>
                  </li>
                </ol>
              ) : (
                <p className="mute">เลือกยี่ห้อ แล้วเราจะบอกทีละขั้น</p>
              )}
              {b?.note && <p className="mute sm">{b.note}</p>}
              <button type="button" className="lnk jsl" onClick={props.onHelp}>หาโฟลเดอร์ไม่เจอ</button>
            </section>
            {!member && (
              <section className="box qh">
                <div>
                  <h2>ถ่ายด้วยมือถือหรือ iPad</h2>
                  <p className="mute">สแกนแล้วถ่ายได้เลย หรือเลือกรูปจากแกลเลอรี</p>
                  <p className="mute sm">ใช้กล้องใหญ่ ให้ส่งรูปเข้ามือถือด้วยแอปของกล้องก่อน</p>
                </div>
                <PhoneCode eventId={props.event.id} duty={duty} />
              </section>
            )}
          </>
        )}
      </div>
      {props.onSkip && (
        <p className="alt">
          ยังไม่ต่อกล้องตอนนี้
          <button type="button" className="lnk" onClick={props.onSkip}>{duty === "booth" ? "ใช้รูปที่มีอยู่" : "ดูหน้านี้ก่อน"}</button>
        </p>
      )}
      {props.onInvite && (
        <p className="alt">
          มีคนอื่นถ่ายให้
          <button type="button" className="lnk" onClick={props.onInvite}>เชิญช่าง</button>
        </p>
      )}
    </main>
  );
}

/** After choosing the folder: nothing counts as connected until a real picture has come through. */
export function FirstShot({ camera, onGuide, onSkip, onHelp }: { camera: CameraFolder; onGuide: () => void; onSkip: () => void; onHelp: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 25_000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <main className="cn tst">
      <span className="pulse" aria-hidden="true" />
      <h1>ถ่ายทดสอบ 1 รูป</h1>
      <p className="mute">กำลังรอรูปแรกจากโฟลเดอร์ {camera.on?.name}</p>
      {camera.trouble && <p className="warnb" role="status">{camera.trouble}</p>}
      {slow && !camera.trouble && (
        <ul className="box chk">
          <li>รูปเข้าโฟลเดอร์ {camera.on?.name} หรือยัง ถ้ายัง แปลว่าเลือกผิดโฟลเดอร์</li>
          <li>กล้องตั้งเป็น JPG หรือ RAW+JPG หรือยัง</li>
          <li>เครื่องนี้ต่อเน็ตอยู่ไหม</li>
        </ul>
      )}
      {camera.older > 0 && (
        <button type="button" className="lnk" onClick={camera.takeOlder}>ส่งรูปเก่าในโฟลเดอร์นี้ด้วย {camera.older} รูป</button>
      )}
      <div className="row">
        <button type="button" className="pill" onClick={onGuide}>← กลับไปหน้าต่อกล้อง</button>
        <button type="button" className="pill" onClick={onHelp}>ขอความช่วยเหลือ</button>
      </div>
      <button type="button" className="lnk" onClick={onSkip}>ไว้ค่อยถ่ายทดสอบ</button>
    </main>
  );
}
