import { lineLink } from "../../lib/offer";
import { useOffer } from "../../lib/useOffer";
import { Sheet } from "./parts";

const TIPS: Record<string, [string, string][]> = {
  camera: [
    ["หาโฟลเดอร์รูปไม่เจอ", "ถ่าย 1 รูป แล้วค้นชื่อไฟล์รูปในคอม โฟลเดอร์ที่เจอคือโฟลเดอร์ที่ต้องเลือก"],
    ["ถ่ายแล้วรูปไม่ขึ้น", "ตั้งกล้องเป็น JPG หรือ RAW+JPG แล้วดูว่าโปรแกรมกล้องยังเปิดอยู่"],
    ["สายหลุด หรือคอมดับ", "เสียบใหม่ เปิดหน้านี้ แล้วกด “ต่อกล้องอีกครั้ง” รูปในโฟลเดอร์ที่ยังไม่ส่งจะส่งต่อเอง"],
  ],
  net: [
    ["เน็ตช้าหรือหลุด", "ถ่ายต่อได้เลย รูปอยู่ในเครื่องครบ เน็ตกลับมาแล้วส่งให้เอง"],
    ["เน็ตของงานใช้ไม่ได้", "เปิดฮอตสปอตจากมือถือ แล้วต่อคอมกับมือถือเครื่องนั้น"],
    ["ส่งรูปจากมือถือ", "เปิดหน้านี้ค้างไว้จนครบ ถ้าปิดไปแล้ว เลือกรูปชุดเดิมอีกครั้งได้ รูปที่ส่งแล้วจะไม่ซ้ำ"],
  ],
  guest: [
    ["แขกสแกนแล้วไม่เห็นรูป", "รูปบรรยากาศต้องกดปล่อยก่อน ส่วน Backdrop ขึ้นเอง รอราวครึ่งนาที"],
    ["แขกขอเอารูปออก", "แตะรูปนั้น แล้วกด “ซ่อนจากแขก”"],
  ],
};

/** The quick answers first, a person second. The LINE button appears once Phodee's LINE account is set on the admin page. */
export function Help({ eventName, onClose }: { eventName?: string; onClose: () => void }) {
  const { line } = useOffer();
  return (
    <Sheet label="ขอความช่วยเหลือ" onClose={onClose}>
      <div className="stack hlp">
        <div className="ch">
          <h2>ติดตรงไหน</h2>
          <button type="button" className="pill" onClick={onClose}>ปิด</button>
        </div>
        {(
          [
            ["camera", "กล้อง"],
            ["net", "เน็ตและการส่งรูป"],
            ["guest", "แขก"],
          ] as const
        ).map(([k, name]) => (
          <section key={k}>
            <h3>{name}</h3>
            {TIPS[k].map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
        ))}
        {line ? (
          <>
            <a className="go wide" href={lineLink(line)} target="_blank" rel="noreferrer">ทักทีม Phodee ทาง LINE</a>
            {eventName && <p className="mute sm">บอกชื่องาน “{eventName}” แล้วส่งภาพหน้าจอมา จะช่วยได้เร็วขึ้น</p>}
          </>
        ) : (
          <a className="go wide" href="/manual" target="_blank" rel="noreferrer">เปิดคู่มือ</a>
        )}
      </div>
    </Sheet>
  );
}
