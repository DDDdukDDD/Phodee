import { useState } from "react";
import { FACE_FIND } from "./lib/features";
import "./features.css";

/** Made by the Studio's own editor from the same photo. */
const TONES = [
  { id: "golden", name: "แสงทอง" },
  { id: "airy", name: "ขาวใส" },
  { id: "fade", name: "ฟิล์ม" },
  { id: "bw", name: "คลาสสิก" },
];

/** One event, each part with its own people: the same list as in the Studio. Names are made up. */
const CREW = [
  { pic: "backdrop_01_couple_classic", duty: "Backdrop", who: "ต้น" },
  { pic: "ceremony_03_wai_garlands", duty: "บรรยากาศ", who: "มายด์ และ เจ" },
  { pic: "afterparty_01_sunglasses", duty: "Photobooth", who: "บี" },
];

/** What Phodee does besides the cards, shown rather than told. */
export function Features() {
  const [tone, setTone] = useState(TONES[0]);
  const [at, setAt] = useState(50);
  return (
    <section id="features" className="lp-feat">
      <div className="lp-wrap">
        <h2>
          <span>งานหลังกดชัตเตอร์</span> <span>ให้เราช่วย</span>
        </h2>
        <p className="lp-sub">
          <span>แต่งโทน แบ่งงานกับทีม และส่งรูปให้แขก</span> <span>จบในที่เดียว</span>
        </p>
        <div className="lp-edit">
          <div>
            <div className="lp-ba" style={{ "--at": `${at}%` } as React.CSSProperties}>
              <img src="/landing/tone-original.webp" width={1080} height={720} alt="รูปก่อนแต่ง" loading="lazy" />
              <img className="aft" src={`/landing/tone-${tone.id}.webp`} width={1080} height={720} alt={`รูปเดียวกัน โทน${tone.name}`} loading="lazy" />
              <i aria-hidden="true" />
              <span>ก่อน</span>
              <span>หลัง</span>
              <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="ลากเทียบรูปก่อนและหลังแต่ง" />
            </div>
            <div className="lp-tones" role="group" aria-label="เลือกโทน">
              {TONES.map((t) => (
                <button key={t.id} type="button" aria-pressed={t === tone} onClick={() => setTone(t)}>
                  {t.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3>
              <span>แต่งรูปได้เลย</span> <span>ไม่ต้องเปิดโปรแกรมอื่น</span>
            </h3>
            <ul>
              <li>ตั้งโทนครั้งเดียว รูปใหม่ได้สีเดียวกันทุกรูป</li>
              <li>ใส่ LUT ที่คุณใช้อยู่ได้ <em>Brand</em></li>
              <li>ปรับแสง สี ความคม ครอป และหมุน</li>
              <li>แต่งหลายรูปพร้อมกัน กลับเป็นรูปเดิมได้เสมอ</li>
            </ul>
          </div>
        </div>
        <div className="lp-edit lp-crew">
          <div>
            <h3>
              <span>งานเดียว แบ่งกันถ่าย</span> <span>ได้หลายช่าง</span>
            </h3>
            <ul>
              <li>รับได้ทั้งงานแต่ง รับปริญญา งานบริษัท ปาร์ตี้ หรือตั้งประเภทงานเอง</li>
              <li>งานเดียวมีได้ทั้ง Backdrop บรรยากาศ และ Photobooth</li>
              <li>เพิ่มช่างด้วย QR สแกน ใส่ชื่อ แล้วถ่ายได้เลย</li>
              <li>ดูรูปแยกตามช่างได้ แขกเห็นรวมในอัลบั้มเดียว</li>
            </ul>
          </div>
          <div className="lp-team2" aria-hidden="true">
            <p>
              <b>มิ้นท์ & ต้น</b> <small>งานแต่ง</small>
            </p>
            {CREW.map((c) => (
              <div key={c.duty}>
                <img src={`/demo-photos/thumbs/${c.pic}.jpg`} alt="" loading="lazy" />
                <b>{c.duty}</b>
                <span>ช่าง{c.who}</span>
              </div>
            ))}
            <p className="add">+ เพิ่มช่าง</p>
          </div>
        </div>
        <ul className="lp-three">
          <li>
            <div className="lp-cams" aria-hidden="true">
              <b>Canon</b>
              <b>Nikon</b>
              <b>Sony</b>
              <b>Fujifilm</b>
              <small>และยี่ห้ออื่น</small>
            </div>
            <h3>ต่อกล้องได้ทุกยี่ห้อ</h3>
            <p>แค่กล้องส่งรูปเข้าคอมได้ ถ่ายแล้วรูปขึ้นระบบเอง</p>
          </li>
          <li>
            <div className="lp-fan" aria-hidden="true">
              {["film", "magazine", "pop"].map((c) => (
                <img key={c} src={`/landing/card-${c}.webp`} alt="" loading="lazy" />
              ))}
            </div>
            <h3>ตั้งแบบการ์ดของงานไว้ได้</h3>
            <p>มี 16 แบบ ใส่โลโก้ ชื่อ และสีของงาน ตั้งครั้งเดียวใช้ได้ทั้งงาน</p>
          </li>
          <li>
            <div className="lp-face" aria-hidden="true">
              <img src="/landing/faces.webp" alt="" loading="lazy" />
              <i />
            </div>
            <h3>
              {FACE_FIND}
            </h3>
            <p>แขกถ่ายหน้าตัวเอง แล้วเจอรูปของตัวเองในอัลบั้ม คุณเลือกเปิดเป็นงานๆ อยู่ในแพ็กเกจ Brand</p>
          </li>
        </ul>
      </div>
    </section>
  );
}
