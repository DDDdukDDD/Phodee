import { useEffect, useState } from "react";
import "./landing.css";

const START = "/studio";

const COLOURS = ["#0F1B33", "#5B1220", "#1C2E24", "#141414", "#C8102E", "#E9DFC7"];
const KINDS = ["งานแต่ง", "งานเลี้ยงบริษัท", "เปิดตัวแบรนด์", "งานโรงเรียน / รับปริญญา", "ร้านอาหาร / คาเฟ่", "ปาร์ตี้ส่วนตัว"];

const FLOW = [
  ["ถ่ายตามปกติ", "ใช้กล้องและโปรแกรมที่คุณถนัด Phodee เฝ้าโฟลเดอร์ให้ รูปทุกใบขึ้นระบบเองระหว่างงาน"],
  ["เลือกรูป แตะเดียว", "เลือกรูป เลือกโทนสีและกรอบที่มีโลโก้กับสีของงาน แล้วกดสร้าง QR"],
  ["แขกสแกน รับ แชร์", "QR เดียว แขกได้รูปความละเอียดเต็มทันที บันทึกหรือส่งต่อเข้า LINE ได้ในแตะเดียว"],
];

const FEATURES = [
  { tag: "Auto import", title: "ต่อกล้องครั้งเดียว รูปขึ้นเองทั้งงาน", text: "เลือกโฟลเดอร์ที่โปรแกรมกล้องบันทึกรูป รูปใหม่ขึ้นระบบเองภายในไม่กี่วินาที ไม่ต้องลากไฟล์", wide: true },
  { tag: "Frames", title: "กรอบพร้อมใช้", text: "รูปเดี่ยว 4×6 แนวนอน 6×4 และแบบ 2×6 ปรับซูมและตำแหน่งได้ทีละรูป" },
  { tag: "Brand frame", title: "โลโก้และสีของงาน", text: "ใส่โลโก้ เลือกสีประจำงาน การ์ดและหน้าแขกเปลี่ยนตามทันที" },
  { tag: "Studio tone", title: "โทนสีในแตะเดียว", text: "8 โทนพร้อมใช้ ปรับแสง คอนทราสต์ ความนุ่ม และผิวเนียนได้เอง" },
  { tag: "Privacy by design", title: "ไม่สแกนใบหน้าแขก", text: "แขกไม่ต้องเซลฟี่ ไม่เก็บข้อมูลชีวภาพ สบายใจตาม PDPA", soft: true },
];

const GALLERY = [
  ["งานแต่ง", "/demo-photos/reception_01_sparkler_entrance.jpg"],
  ["รับปริญญา", "/landing/grad-3.jpg"],
  ["งานบริษัท", "/landing/corp-2.jpg"],
  ["อีเวนต์ / คอนเสิร์ต", "/landing/event-2.jpg"],
];

const FAQ = [
  ["ต้องใช้กล้องรุ่นไหน", "ใช้กล้องที่คุณมีอยู่ได้ ขอแค่ส่งรูปเข้าโฟลเดอร์บนคอมได้ ผ่านสาย Wi-Fi หรือโปรแกรมของกล้อง Phodee จะดึงรูปใหม่จากโฟลเดอร์นั้นให้เอง"],
  ["แขกต้องลงแอปหรือสมัครอะไรไหม", "ไม่ต้อง แขกเปิดกล้องมือถือสแกน QR บนการ์ด แล้วกดบันทึกรูปหรือแชร์ต่อได้ทันที"],
  ["ทดลองฟรีได้แค่ไหน", "ใช้ได้ทุกฟีเจอร์ไม่จำกัดเวลา ทั้งต่อกล้อง เลือกกรอบ และทำการ์ด แต่การ์ดจะมีลายน้ำ “ตัวอย่าง” สูงสุด 50 รูปต่องาน และอัลบั้มเก็บ 3 วัน เมื่อพร้อมใช้กับงานจริงค่อยจ่ายงานละ ฿390"],
  ["รูปเก็บไว้นานแค่ไหน", "โหมดทดลองเก็บ 3 วัน แพ็กเกจ Signature เก็บอัลบั้มออนไลน์ 30 วัน แพ็กเกจ Brand เก็บ 90 วัน เมื่อครบกำหนดรูปจะถูกลบเอง"],
  ["ใส่โลโก้และสีของบริษัทได้ไหม", "ได้ แพ็กเกจ Brand ใส่โลโก้และสีของเจ้าภาพบนการ์ด พร้อมปุ่มจองคิวของร้านบนหน้าแขก ส่วนแพ็กเกจงานบริษัท (เริ่ม ฿1,500) ซ่อนชื่อ Phodee บนหน้าแขก และดูได้ว่าแขกเปิดรูปไปกี่ใบ"],
  ["ข้อมูลแขกปลอดภัยไหม", "Phodee ไม่สแกนใบหน้าและไม่เก็บข้อมูลชีวภาพ แขกได้รูปจากการสแกน QR ของการ์ดตัวเองเท่านั้น"],
];

const MODULES = "1011010110101100101101011001011010110100110101011010010110110100101101010110";
/** Looks like a QR code on the sample card; it is only a picture. */
const QrMark = () => (
  <svg viewBox="0 0 21 21" fill="#111">
    {[[0, 0], [14, 0], [0, 14]].map(([x, y]) => (
      <g key={`${x}${y}`}>
        <path d={`M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z`} fillRule="evenodd" />
        <rect x={x + 2} y={y + 2} width="3" height="3" />
      </g>
    ))}
    {Array.from({ length: 21 * 21 }, (_, i) => [i % 21, Math.floor(i / 21)])
      .filter(([x, y]) => !((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)))
      .filter(([x, y]) => MODULES[(x * 7 + y * 13) % MODULES.length] === "1")
      .map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
      ))}
  </svg>
);

const Arrow = () => <i className="arr" aria-hidden="true">→</i>;

/** Light or dark writing, whichever reads on the chosen card colour. */
const inkOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#1A1A1A" : "#FFFFFF";
};

type FrameId = "strip" | "single" | "grid";
const FRAMES: { id: FrameId; name: string }[] = [
  { id: "strip", name: "แถบ 3 รูป" },
  { id: "single", name: "รูปเดี่ยว 4×6" },
  { id: "grid", name: "4 รูป 4×6" },
];

/** Ready-made examples, one per kind of event. Photos are illustrations, not customers' events. */
const SAMPLES = [
  { id: "wedding", name: "งานแต่ง", title: "งานแต่ง มิ้นท์ & ต้น", date: "14 กุมภาพันธ์ 2027", colour: "#0F1B33" },
  { id: "grad", name: "รับปริญญา", title: "ยินดีด้วย บัณฑิตรุ่น 2027", date: "12 มีนาคม 2027", colour: "#5B1220" },
  { id: "corp", name: "งานบริษัท", title: "New Year Party 2027", date: "27 ธันวาคม 2026", colour: "#141414" },
  { id: "brand", name: "เปิดตัวแบรนด์", title: "Pop-up Store Opening", date: "5 เมษายน 2027", colour: "#E9DFC7" },
  { id: "party", name: "วันเกิด / ปาร์ตี้", title: "Happy Birthday ข้าวหอม", date: "8 มิถุนายน 2027", colour: "#1C2E24" },
  { id: "event", name: "อีเวนต์ / คอนเสิร์ต", title: "Summer Night Fest", date: "20 เมษายน 2027", colour: "#C8102E" },
];
const photosOf = (kind: string) => [1, 2, 3, 4].map((n) => `/landing/${kind}-${n}.jpg`);

/** The card a guest receives, from sample photos of each kind of event, in each frame. */
function TryCard() {
  const [kind, setKind] = useState(SAMPLES[0]);
  const [frame, setFrame] = useState<FrameId>("strip");
  const [title, setTitle] = useState(SAMPLES[0].title);
  const [colour, setColour] = useState(SAMPLES[0].colour);
  // Fetch every example's photos once the page is idle, so switching kinds shows no blank frames.
  useEffect(() => {
    const t = window.setTimeout(() => SAMPLES.forEach((s) => photosOf(s.id).forEach((src) => (new Image().src = src))), 1500);
    return () => window.clearTimeout(t);
  }, []);

  const pick = (s: (typeof SAMPLES)[number]) => {
    setKind(s);
    setTitle(s.title);
    setColour(s.colour);
  };
  const photos = photosOf(kind.id);
  const shown = frame === "strip" ? photos.slice(0, 3) : frame === "single" ? photos.slice(0, 1) : photos;
  const ink = inkOn(colour);

  return (
    <div className="try" id="try">
      <div className="try-head">
        <span>
          <i className="dot" /> ลองทำการ์ดของคุณ
        </span>
        <span className="mute">ไม่ต้องสมัคร</span>
      </div>
      <div className="try-kinds" role="group" aria-label="ประเภทงาน">
        {SAMPLES.map((s) => (
          <button key={s.id} aria-pressed={s.id === kind.id} onClick={() => pick(s)}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="try-body">
        <div className="stage">
          <div className={`lp-card ${frame}`} style={{ background: colour, color: ink }}>
            <div className="lp-shots">
              {shown.map((src, i) => (
                <img key={src} src={src} alt={i === 0 ? `ภาพประกอบ${kind.name}` : ""} />
              ))}
            </div>
            <div className="card-foot">
              <div>
                <b>{title || "ชื่องาน"}</b>
                <small>{kind.date}</small>
              </div>
              <span className="qr" aria-hidden="true">
                <QrMark />
              </span>
            </div>
          </div>
        </div>
        <div className="try-form">
          <div className="step">
            <span>
              <b>01</b> กรอบ
            </span>
            <div className="lp-frames" role="group" aria-label="กรอบ">
              {FRAMES.map((f) => (
                <button key={f.id} aria-pressed={f.id === frame} onClick={() => setFrame(f.id)}>
                  <i className={`lp-mini ${f.id}`} aria-hidden="true">
                    {Array.from({ length: f.id === "strip" ? 3 : f.id === "single" ? 1 : 4 }, (_, i) => (
                      <em key={i} />
                    ))}
                  </i>
                  {f.name}
                </button>
              ))}
            </div>
          </div>
          <label className="step">
            <span>
              <b>02</b> ชื่องาน
            </span>
            <input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="step">
            <span>
              <b>03</b> สีของงาน
            </span>
            <div className="lp-swatch">
              {COLOURS.map((c) => (
                <button key={c} aria-label={`สี ${c}`} aria-pressed={c === colour} style={{ background: c }} onClick={() => setColour(c)} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="try-foot">
        <span className="mute">นี่คือการ์ดที่แขกได้รับ · รูปในตัวอย่างเป็นภาพประกอบ</span>
        <a className="link" href={START}>
          ใช้กับงานจริงฟรี →
        </a>
      </div>
    </div>
  );
}

export function Landing() {
  const [open, setOpen] = useState(-1);
  useEffect(() => {
    document.title = "Phodee · โฟโต้บูธจากกล้องของช่างภาพ";
  }, []);

  return (
    <div className="lp">
      <header className="lp-nav wrap">
        <a className="lp-logo" href="/">
          Phodee<i>.</i>
        </a>
        <nav aria-label="เมนู">
          <a href="#flow">วิธีทำงาน</a>
          <a href="#features">ฟีเจอร์</a>
          <a href="#pricing">ราคา</a>
          <a href="#faq">คำถาม</a>
          <a href={START}>เข้าสู่ระบบ</a>
        </nav>
        <a className="btn" href={START}>
          เริ่มใช้ฟรี
        </a>
      </header>

      <section className="hero wrap">
        <div className="hero-text">
          <p className="badge">
            <i className="dot" /> Photobooth for photographers
          </p>
          <h1>
            เปลี่ยนโมเมนต์ดีๆ
            <br />
            ให้เป็น<mark>ภาพความทรงจำ</mark>
            <br />
            เริ่มต้นฟรี
          </h1>
          <p className="lp-lead">ใช้งานง่าย มีโฟโต้บูธส่วนตัว สร้างภาพได้ตามที่ต้องการ</p>
          <p className="mute">
            ถ่ายด้วยกล้องที่คุณใช้อยู่ รูปขึ้นระบบเอง ทำการ์ดพร้อม QR ในไม่กี่วินาที แขกสแกนแล้วได้รูปทันที
            ไม่ต้องเช่าตู้ ไม่ต้องลงแอป
          </p>
          <div className="cta">
            <a className="btn big" href={START}>
              เริ่มงานแรกฟรี <Arrow />
            </a>
            <a className="link" href="#flow">
              ดูการทำงานจริง
            </a>
          </div>
          <p className="small mute">ไม่ต้องใช้บัตรเครดิต · ตั้งค่าเสร็จใน 5 นาที</p>
          <ul className="points">
            <li>
              <b>แขกไม่ต้องเซลฟี่</b>
              <span>ไม่สแกนใบหน้า ไม่เก็บข้อมูลชีวภาพ</span>
            </li>
            <li>
              <b>ใช้กล้องที่มีอยู่</b>
              <span>ต่อกล้องเดิมของคุณ รูปขึ้นระบบเอง</span>
            </li>
            <li>
              <b>ไม่ต้องลงแอป</b>
              <span>สแกนด้วยกล้องมือถือได้เลย</span>
            </li>
          </ul>
        </div>
        <TryCard />
      </section>

      <section className="lp-kinds">
        <div className="wrap">
          <b>ใช้ได้กับทุกงาน</b>
          <ul>
            {KINDS.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band wrap" id="flow">
        <p className="eyebrow">The flow</p>
        <h2>จากชัตเตอร์ถึงมือแขก โดยที่คุณไม่ต้องวางกล้อง</h2>
        <ol className="lp-flow">
          {FLOW.map(([t, d], i) => (
            <li key={t}>
              <i>{String(i + 1).padStart(2, "0")}</i>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="band tint" id="features">
        <div className="wrap">
          <p className="eyebrow">Features</p>
          <h2>ผู้ช่วยที่ทำงานเงียบ ๆ อยู่เบื้องหลังทุกงาน</h2>
          <ul className="bento">
            {FEATURES.map((f) => (
              <li key={f.tag} className={[f.wide && "wide", f.soft && "soft"].filter(Boolean).join(" ") || undefined}>
                <small>{f.tag}</small>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band wrap">
        <p className="eyebrow">Sample gallery</p>
        <h2>รูปตัวอย่างจากทุกประเภทงาน</h2>
        <ul className="gallery">
          {GALLERY.map(([label, file]) => (
            <li key={file}>
              <img src={file} alt={`ภาพประกอบ ${label}`} loading="lazy" decoding="async" />
              <span>{label}</span>
            </li>
          ))}
        </ul>
        <p className="small mute">ภาพประกอบ ไม่ใช่รูปจากงานของลูกค้า</p>
      </section>

      <section className="band white" id="pricing">
        <div className="wrap">
          <p className="eyebrow">Pricing</p>
          <h2>จ่ายเป็นงาน ไม่มีรายเดือน</h2>
          <p className="mute sub">ลองทุกฟีเจอร์ฟรี จ่ายเมื่อเปิดให้แขกสแกนจริง</p>
          <ul className="prices">
            <li>
              <small>Trial</small>
              <p className="lp-price">ฟรี</p>
              <p>ลองได้ทุกอย่างไม่จำกัดเวลา การ์ดมีลายน้ำ “ตัวอย่าง” สูงสุด 50 รูปต่องาน อัลบั้มเก็บ 3 วัน</p>
              <a className="btn ghost" href={START}>
                สมัครฟรี
              </a>
            </li>
            <li className="pop">
              <small>Signature · แนะนำ</small>
              <p className="lp-price">
                ฿390 <span>/ งาน</span>
              </p>
              <p>QR ใช้จริงไม่จำกัดแขกและรูป ทุกฟีเจอร์ อัลบั้มออนไลน์ 30 วัน ชื่อสตูดิโอของคุณบนทุกการ์ด</p>
              <a className="btn" href={START}>
                เริ่มงานแรก
              </a>
            </li>
            <li>
              <small>Brand</small>
              <p className="lp-price">
                ฿590 <span>/ งาน</span>
              </p>
              <p>ทุกอย่างใน Signature เพิ่มปุ่มจองคิวของร้านบนหน้าแขก อัลบั้ม 90 วัน</p>
              <a className="btn ghost" href={START}>
                เริ่มงานแบรนด์
              </a>
            </li>
          </ul>
          <ul className="more">
            <li>
              <b>เหมา 5 งาน ฿1,490</b> เฉลี่ยงานละ ฿298 ใช้ภายใน 12 เดือน
            </li>
            <li>
              <b>งานบริษัท เริ่ม ฿1,500</b> โลโก้แบรนด์ ซ่อนชื่อ Phodee ดูจำนวนแขกที่เปิดรูป
            </li>
          </ul>
          <p className="small mute">จ่ายด้วยพร้อมเพย์หรือบัตร ออกใบกำกับภาษีให้</p>
        </div>
      </section>

      <section className="band tint-soft" id="faq">
        <div className="wrap narrow">
          <p className="eyebrow center">FAQ</p>
          <h2 className="center">คำถามที่พบบ่อย</h2>
          <ul className="faq">
            {FAQ.map(([q, a], i) => (
              <li key={q}>
                <button aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                  {q}
                  <i aria-hidden="true">{open === i ? "−" : "+"}</i>
                </button>
                {open === i && <p>{a}</p>}
              </li>
            ))}
          </ul>
        </div>
        <div className="wrap">
          <div className="final">
            <h2>
              งานถัดไปของคุณ
              <br />
              ควรถูกจดจำแบบนี้
            </h2>
            <p>ตั้งชื่อสตูดิโอ แล้วทำการ์ดใบแรกได้ในห้านาที ไม่ต้องใช้บัตรเครดิต</p>
            <a className="btn light big" href={START}>
              เริ่มใช้ Phodee ฟรี <Arrow />
            </a>
          </div>
        </div>
      </section>

      <footer className="lp-foot wrap">
        <div>
          <a className="lp-logo" href="/">
            Phodee<i>.</i>
          </a>
          <p className="mute">โฟโต้บูธจากกล้องของช่างภาพ แขกสแกน QR รับรูปทันที</p>
        </div>
        <nav aria-label="ลิงก์ท้ายหน้า">
          <div>
            <b>ผลิตภัณฑ์</b>
            <a href="#flow">วิธีทำงาน</a>
            <a href="#features">ฟีเจอร์</a>
            <a href="#pricing">ราคา</a>
            <a href="#faq">คำถามที่พบบ่อย</a>
          </div>
          <div>
            <b>เริ่มต้นใช้งาน</b>
            <a href={START}>สมัครฟรี</a>
            <a href={START}>เข้าสู่ระบบ</a>
            <a href="/manual">คู่มือ</a>
          </div>
          <div>
            <b>สำหรับแขก</b>
            <a href="/get">รับรูปจากรหัสใต้การ์ด</a>
            <a href="/album">เปิดอัลบั้ม</a>
          </div>
        </nav>
        <p className="small mute copy">© {new Date().getFullYear()} Phodee</p>
      </footer>
    </div>
  );
}
