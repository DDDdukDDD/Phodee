import { useEffect, type ReactNode } from "react";
import { Back } from "./Back";
import { MANUAL } from "./lib/pages";
import { TIPS } from "./studio/flow/tips";
import "./guide.css";

/** The manual on the website: one short part for each thing a photographer does, with the real screen beside it.
    Every name in “ ” is a button or a word on the screen; tests/guide.test.ts checks that it is still there. */
const PARTS: { id: string; nav: string; title: string; lead: string; steps: ReactNode[]; note?: string; pic: string; alt: string; tall?: boolean }[] = [
  {
    id: "new",
    nav: "สร้างงาน",
    title: "1. สร้างงาน",
    lead: "ทำครั้งเดียวต่อหนึ่งงาน",
    steps: [
      <>เข้า Studio แล้วกด <b>“สร้างงาน”</b></>,
      <>เลือกประเภทงาน ใส่ชื่องานกับวันที่ และใส่รูปปกถ้ามี</>,
      <>ติ๊กว่างานนี้ถ่ายอะไรบ้าง เลือกได้มากกว่า 1 อย่าง แล้วกด <b>“สร้างงาน”</b></>,
    ],
    note: "มีช่างหลายคน กด “เชิญช่าง” ในหน้าภาพรวม ให้ช่างสแกนแล้วใส่ชื่อ เข้างานได้เลย",
    pic: "new",
    alt: "หน้าสร้างงาน มีประเภทงาน ชื่องาน วันที่ และรูปปก",
  },
  {
    id: "camera",
    nav: "ต่อกล้อง",
    title: "2. ต่อกล้อง",
    lead: "ทำครั้งแรกครั้งเดียว ใช้คอมที่เปิดด้วย Chrome หรือ Edge",
    steps: [
      <>กด <b>“ต่อกล้อง”</b> แล้วเลือกยี่ห้อกล้อง</>,
      <>เสียบสาย USB เปิดโปรแกรมของกล้อง แล้วถ่าย 1 รูป</>,
      <>กด <b>“เลือกโฟลเดอร์นั้น”</b> แล้วเลือกโฟลเดอร์ที่รูปไปอยู่ จากนั้นถ่ายแล้วรูปเข้าเอง</>,
    ],
    note: "ไม่มีสาย หรือใช้มือถือถ่าย สแกน QR ในหน้าเดียวกันด้วยมือถือ แล้วถ่ายหรือเลือกรูปได้เลย",
    pic: "camera",
    alt: "หน้าต่อกล้อง บอกทีละขั้นตามยี่ห้อ",
  },
  {
    id: "backdrop",
    nav: "Backdrop",
    title: "ถ่าย Backdrop",
    lead: "ถ่ายแล้วแขกเห็นเอง ไม่ต้องกดอะไร",
    steps: [
      <>ถ่ายได้เลย รูปใหม่ขึ้นบนสุด และถึงมือถือแขกในไม่กี่วินาที</>,
      <>ให้แขกสแกน QR บนจอ หรือกด <b>“เต็มจอ”</b> แล้วหันจอให้แขก</>,
      <>รูปไหนไม่อยากให้เห็น แตะรูปนั้น แล้วกด <b>“ซ่อนจากแขก”</b></>,
    ],
    pic: "backdrop",
    alt: "หน้า Backdrop มีรูปที่ถ่ายและ QR สำหรับแขก",
  },
  {
    id: "roam",
    nav: "บรรยากาศ",
    title: "ถ่ายบรรยากาศ",
    lead: "เดินถ่ายไปก่อน แล้วค่อยเลือกรูปที่จะให้แขกเห็น",
    steps: [
      <>กด <b>“เลือกรูปจากเครื่อง”</b> รูปจะรออยู่ใน “รอคัด” แขกยังไม่เห็น</>,
      <>ติ๊กรูปที่ชอบ</>,
      <>กด <b>“ปล่อยให้แขกเห็น”</b></>,
    ],
    note: "ไม่อยากคัด เลื่อนสวิตช์ไปที่ “ปล่อยอัตโนมัติ” รูปใหม่จะขึ้นให้แขกเอง",
    pic: "roam",
    alt: "หน้าบรรยากาศ ติ๊กเลือกรูปแล้วมีปุ่มปล่อยให้แขกเห็น",
  },
  {
    id: "booth",
    nav: "Photobooth",
    title: "ทำการ์ด Photobooth",
    lead: "เลือกรูป ได้การ์ดพร้อม QR ให้แขกคนนั้น",
    steps: [
      <>แตะรูปที่จะใช้ หรือกด <b>“เลือก 3 รูปล่าสุด”</b></>,
      <>เลือกแบบการ์ดกับสีพื้น อยากแต่งรูปบนการ์ด กด “ปรับละเอียด”</>,
      <>กด <b>“สร้างการ์ด”</b> แล้วให้แขกสแกน QR ที่ขึ้นมา</>,
    ],
    note: "เปิด “อัตโนมัติ” ไว้ ถ่ายครบแล้วระบบทำการ์ดกับ QR ให้เอง",
    pic: "booth",
    alt: "หน้า Photobooth มีรูปด้านซ้าย การ์ดตรงกลาง และแบบการ์ดด้านขวา",
  },
  {
    id: "edit",
    nav: "แต่งรูป",
    title: "แต่งรูป",
    lead: "ตั้งโทนครั้งเดียว รูปใหม่ได้สีนั้นทุกรูป",
    steps: [
      <>กดปุ่ม <b>“โทน”</b> เหนือรูป เลือกโทนที่ชอบ งานฟรีและ Brand กด “เพิ่ม LUT” ใช้ไฟล์ .cube ของคุณได้</>,
      <>กด <b>“ใช้โทนนี้กับรูปใหม่”</b></>,
      <>อยากแต่งทีละรูป แตะรูป กด <b>“แต่งรูป”</b> ปรับแสง สี หรือครอป แล้วกด “บันทึก”</>,
    ],
    note: "ไฟล์เดิมเก็บไว้เสมอ กด “ล้างค่า” แล้วบันทึก ก็ได้รูปเดิมคืน",
    pic: "edit",
    alt: "หน้าแต่งรูป มีโทนให้เลือกและตัวปรับแสงสี",
  },
  {
    id: "guest",
    nav: "แขกรับรูป",
    title: "แขกรับรูป",
    lead: "แขกไม่ต้องลงแอป และไม่ต้องสมัคร",
    steps: [
      <>เปิดกล้องมือถือ ส่องที่ QR แล้วแตะลิงก์</>,
      <>แตะรูปที่ชอบ แล้วกด <b>“บันทึกรูปนี้”</b></>,
      <>เปิดหน้าไว้ รูปใหม่จะขึ้นเพิ่มเอง</>,
      <>ถ้าคุณเปิดค้นหาด้วยใบหน้าไว้ แขกกด <b>“ค้นหารูปของฉัน”</b> แล้วถ่ายหน้าตัวเอง</>,
    ],
    note: "เปิดค้นหาด้วยใบหน้าได้ที่หน้าภาพรวมของงาน มีในงานฟรีและ Brand เปิดแล้วทำป้าย QR ใหม่ เพราะบนป้ายมีข้อความแจ้งแขก",
    pic: "guest",
    alt: "อัลบั้มที่แขกเห็นบนมือถือ",
    tall: true,
  },
  {
    id: "deliver",
    nav: "ส่งงาน",
    title: "ส่งงานให้ลูกค้า",
    lead: "หลังจบงาน ส่งลิงก์เดียวได้ครบทุกอย่าง",
    steps: [
      <>เปิดงาน แล้วกด <b>“ส่งงาน”</b></>,
      <>มีไฟล์เต็มหรือวิดีโอ กด <b>“ใส่ลิงก์”</b> วางลิงก์ OneDrive หรือ Google Drive</>,
      <>กด <b>“ส่งทาง LINE”</b> แล้วเลือกลูกค้า</>,
    ],
    note: "ดูวันที่ลบอัลบั้มในหน้าเดียวกัน และบอกให้ลูกค้าโหลดเก็บก่อนวันนั้น",
    pic: "deliver",
    alt: "หน้าส่งงาน พร้อมตัวอย่างที่ลูกค้าจะได้รับ",
  },
];

export function Guide() {
  useEffect(() => {
    document.title = MANUAL.title;
    // The page is drawn after the browser looked for the part named in the address.
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <main className="page manual gd">
      <Back />
      <header>
        <h1>วิธีใช้ Phodee</h1>
        <p className="mute">อ่านแค่ส่วนที่คุณทำก็พอ ส่วนละ 3 ขั้น</p>
        <nav aria-label="เรื่องในคู่มือ">
          {PARTS.map((p) => <a key={p.id} href={`#${p.id}`}>{p.nav}</a>)}
          <a href="#fix">ติดปัญหา</a>
        </nav>
      </header>
      {PARTS.map((p) => (
        <section key={p.id} id={p.id} className={p.tall ? "gp tall" : "gp"}>
          <div>
            <h2>{p.title}</h2>
            <p className="mute">{p.lead}</p>
            <ol>{p.steps.map((s, i) => <li key={i}><span>{s}</span></li>)}</ol>
            {p.note && <p className="tipb">{p.note}</p>}
          </div>
          <img src={`/manual/new/${p.pic}.webp`} alt={p.alt} width={p.tall ? 585 : 1180} height={p.tall ? 1040 : 720} loading="lazy" decoding="async" />
        </section>
      ))}
      <section id="before">
        <h2>ก่อนวันงาน ซ้อม 1 ครั้ง</h2>
        <p>ในหน้าภาพรวมของงาน กด <b>“เริ่มซ้อม”</b> ระบบจะเช็กกล้อง เน็ต และ QR ให้ แล้วบอกว่ารูปถึงมือถือแขกในกี่วินาที ทำที่สถานที่จริงได้ยิ่งดี</p>
      </section>
      <section id="fix">
        <h2>ติดปัญหาตรงไหน</h2>
        <div className="gf">
          {TIPS.map((t) => (
            <div key={t.id}>
              <h3>{t.name}</h3>
              {t.rows.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <div><p>{a}</p></div>
                </details>
              ))}
            </div>
          ))}
        </div>
      </section>
      <p className="ge2"><a className="go" href="/studio">เข้า Studio</a></p>
    </main>
  );
}
