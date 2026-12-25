import { useEffect, useRef, useState } from "react";
import { TryCard, type Kind } from "./TryCard";
import "./landing.css";

const START = "/studio";
const SAMPLE_CARD = "/p/sample";
/** Phodee's LINE account, like "@phodee". Empty hides every mention of LINE contact. */
const LINE_ID: string = "";
/** Phodee's price for one Signature event, in baht. */
const FEE = 390;

const wedding = (n: number) => `/landing/wedding-${n}.jpg`;
const thumb = (name: string) => `/demo-photos/thumbs/${name}.jpg`;

/** One example for each kind of event. Photos are illustrations, not customers' events. */
const KINDS: Kind[] = [
  { id: "wedding", name: "งานแต่ง", title: "มิ้นท์ & ต้น", date: "14 ก.พ. 2027", colour: "#0F1B33", scene: 1, alt: "เจ้าบ่าวเจ้าสาวยืนคู่กันหน้าซุ้มดอกไม้" },
  { id: "grad", name: "รับปริญญา", title: "บัณฑิต 2027", date: "12 มี.ค. 2027", colour: "#5B1220", scene: 1, alt: "บัณฑิตถือช่อดอกทานตะวัน" },
  { id: "corp", name: "งานบริษัท", title: "ปีใหม่ 2027", date: "8 ม.ค. 2027", colour: "#141414", scene: 2, alt: "เพื่อนร่วมงานในงานเลี้ยงบริษัท" },
  { id: "party", name: "ปาร์ตี้", title: "HBD ข้าวหอม", date: "5 มิ.ย. 2027", colour: "#1C2E24", scene: 1, alt: "ครอบครัวในงานวันเกิด" },
];
const photosOf = (id: string) => [1, 2, 3].map((n) => `/landing/${id}-${n}.jpg`);

const MODULES = "1011010110101100101101011001011010110100110101011010010110110100101101010110";
/** Looks like a QR code on the small cards; it is only a picture. The one to scan is drawn by ScanMe. */
const QrMark = () => (
  <svg className="lp-qr" viewBox="-2 -2 25 25" fill="#0B1B2B" aria-hidden="true">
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

/** The card a guest receives. */
const Card = ({ kind, photos = photosOf(kind.id) }: { kind: Pick<Kind, "id" | "title" | "date" | "colour">; photos?: string[] }) => (
  <div className="lp-card" style={{ background: kind.colour }}>
    {photos.map((src) => (
      <img key={src} src={src} alt="" />
    ))}
    <div>
      <p>
        <b>{kind.title}</b>
        <small>{kind.date}</small>
      </p>
      <QrMark />
    </div>
  </div>
);

/** The guest's page on a phone, as a picture. */
const Phone = ({ kind }: { kind: Kind }) => (
  <div className="lp-phone" aria-hidden="true">
    <div>
      <b>{kind.title}</b>
      <div className="lp-wall">
        <Card kind={kind} />
      </div>
      <span>บันทึกรูป</span>
    </div>
  </div>
);

const Go = ({ href, onClick, children }: { href: string; onClick?: () => void; children: string }) => (
  <a className="lp-go" href={href} onClick={onClick}>
    {children}
    <i aria-hidden="true">→</i>
  </a>
);

function ScanMe() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // openExternalBrowser: LINE's own scanner would otherwise keep the page inside LINE, where saving fails.
    const link = `${window.location.origin}${SAMPLE_CARD}?openExternalBrowser=1`;
    void import("qrcode").then(({ default: QRCode }) => {
      if (canvas.current) void QRCode.toCanvas(canvas.current, link, { width: 400, margin: 2, color: { dark: "#0B1B2B", light: "#FFFFFF" } });
    });
  }, []);
  return <canvas ref={canvas} role="img" aria-label="QR เปิดการ์ดตัวอย่าง" />;
}

const PICKS: [string, number][] = [
  [wedding(2), 1],
  [wedding(1), 2],
  [thumb("backdrop_06_besties_trio"), 0],
  [thumb("backdrop_05_groomsmen"), 0],
  [thumb("backdrop_02_couple_heart"), 3],
  [wedding(3), 0],
];

const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;

const PEOPLE = [
  { photo: "/landing/party-2.jpg", who: "จัดงานเอง", gain: "มือถือเครื่องเดียวก็เริ่มได้", how: "งานวันเกิด งานแต่ง หรืองานโรงเรียน ถ่ายแล้วให้แขกสแกนรับรูปได้เลย" },
  { photo: "/landing/brand-3.jpg", who: "ร้านและแบรนด์", gain: "โลโก้คุณอยู่บนการ์ด", how: "ลูกค้าเก็บรูปไว้และส่งต่อให้เพื่อน ชื่อร้านก็ไปด้วย" },
  { photo: "/landing/corp-2.jpg", who: "บริษัทและทีมจัดงาน", gain: "การ์ดทั้งงานอยู่ในลิงก์เดียว", how: "ส่งลิงก์อัลบั้มครั้งเดียว ไม่ต้องไล่ส่งรูปทีละคน" },
  { photo: "/landing/wedding-2.jpg", who: "ช่างภาพ", gain: "แขกได้การ์ดก่อนกลับบ้าน", how: "ใช้กล้องเดิม ถ่ายตามปกติ รูปขึ้นระบบเอง" },
];

const PLANS = [
  { name: "ทดลอง", price: "ฟรี", per: "ไม่จำกัดเวลา", points: ["ใช้ได้ทุกเครื่องมือ", "50 รูปต่องาน", "การ์ดมีคำว่า “ตัวอย่าง”", "อัลบั้มเก็บ 3 วัน"], go: "ทำการ์ดใบแรกฟรี" },
  { name: "Signature", price: baht(FEE), per: "ต่องาน", points: ["รูปและแขกไม่จำกัด", "การ์ดไม่มีคำว่า “ตัวอย่าง”", "ชื่อสตูดิโอของคุณบนการ์ด", "อัลบั้มเก็บ 30 วัน"], go: "เริ่มจากทดลองฟรี", main: true },
  { name: "Brand", price: "฿590", per: "ต่องาน", points: ["ทุกอย่างใน Signature", "ปุ่มจองคิวของร้านบนหน้าแขก", "อัลบั้มเก็บ 90 วัน"], go: "เริ่มจากทดลองฟรี" },
];

const FAQ = [
  ["ใช้กับกล้องรุ่นไหนได้บ้าง", "กล้องที่ส่งรูปเข้าโฟลเดอร์บนคอมได้ ไม่ว่าจะผ่านสาย Wi-Fi หรือโปรแกรมของกล้อง Phodee จะดึงรูปใหม่จากโฟลเดอร์นั้นให้เอง"],
  ["ใครเห็นรูปในงานบ้าง", "แขกที่มี QR หรือลิงก์จะเห็นการ์ดของตัวเองและการ์ดในอัลบั้มของงานนั้น คุณเลือกได้ว่าจะให้เห็นรูปทั้งหมดด้วยหรือไม่ Phodee ไม่สแกนใบหน้าแขก"],
  ["รูปเก็บไว้นานแค่ไหน", "ทดลอง 3 วัน Signature 30 วัน Brand และงานบริษัท 90 วัน เมื่อครบกำหนดรูปจะถูกลบเอง"],
  ["ใส่โลโก้ของเจ้าภาพได้ไหม", "ได้ ใส่โลโก้และเลือกสีของงานได้ตั้งแต่ตอนทดลอง ถ้าต้องการซ่อนชื่อ Phodee บนหน้าแขกด้วย ให้เลือกแพ็กเกจงานบริษัท"],
];

export function Landing() {
  const [kind, setKind] = useState(KINDS[0]);
  // The card to play with opens on another kind of event, and follows once a visitor picks one.
  const [tryKind, setTryKind] = useState(KINDS[3]);
  useEffect(() => {
    document.title = "Phodee · เก็บทุกโมเมนต์ดีๆ เป็นภาพแห่งความทรงจำ";
    // Fetch the other examples once the page is idle, so switching kinds shows no blank frames.
    const t = window.setTimeout(() => KINDS.forEach((k) => photosOf(k.id).forEach((src) => (new Image().src = src))), 1500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="lp">
      <header className="lp-wrap lp-nav">
        <a className="lp-logo" href="/">
          Phodee<i>.</i>
        </a>
        <nav aria-label="เมนู">
          <a className="wide" href="#make">ลองทำการ์ด</a>
          <a className="wide" href="#how">วิธีทำงาน</a>
          <a className="wide" href="#try">ลองเป็นแขก</a>
          <a href="#price">ราคา</a>
          <a className="wide" href="#faq">คำถาม</a>
          <a className="lp-in" href={START}>เข้าสู่ระบบ</a>
        </nav>
      </header>

      <main>
        <section className="lp-wrap lp-hero">
          <div>
            <h1>
              เก็บทุกโมเมนต์ดีๆ
              <br />
              เป็นภาพแห่ง
              <br />
              <mark>ความทรงจำ</mark>
            </h1>
            <p className="lp-sub">
              <span>ถ่ายรูปในงาน ทำเป็นการ์ดสวยๆ</span> <span>แขกสแกน QR รับได้ทันที ไม่ต้องลงแอป</span>
            </p>
            {/* Stays on this page: a card to play with comes before any sign-in. */}
            <div className="lp-start">
              <Go href="#make">ลองทำการ์ดเลย</Go>
              <p className="lp-note">ไม่ต้องสมัครก่อน</p>
            </div>
          </div>
          <div>
            <div className="lp-scene">
              <img src={`/landing/${kind.id}-${kind.scene}.jpg`} alt={`ภาพประกอบ ${kind.alt}`} />
              <Card kind={kind} />
              <Phone kind={kind} />
            </div>
            <div className="lp-kinds" role="group" aria-label="ดูตัวอย่างตามประเภทงาน">
              {KINDS.map((k) => (
                <button key={k.id} type="button" aria-pressed={k === kind} onClick={() => (setKind(k), setTryKind(k))}>
                  {k.name}
                </button>
              ))}
            </div>
          </div>
        </section>

        <TryCard
          kinds={KINDS}
          kind={tryKind}
          onKind={setTryKind}
          card={({ photos, ...c }) => <Card kind={{ id: tryKind.id, ...c }} photos={photos} />}
          go={(onClick) => (
            <Go href={START} onClick={onClick}>
              ทำต่อกับงานของฉัน
            </Go>
          )}
        />

        <section id="how" className="lp-white">
          <div className="lp-wrap">
            <h2>
              <span>คุณถ่ายรูป</span> <span>ที่เหลือ Phodee ช่วยต่อ</span>
            </h2>
            <ol className="lp-steps">
              <li>
                <div className="lp-shoot">
                  <img src={wedding(2)} alt="" loading="lazy" />
                  <i />
                  <span aria-hidden="true">1/200 &nbsp; f/2.8 &nbsp; ISO 800</span>
                </div>
                <h3>ถ่ายตามปกติ</h3>
                <p>
                  ใช้กล้องและโปรแกรมเดิม ต่อครั้งเดียว <span>รูปใหม่ขึ้นระบบเองทั้งงาน</span>
                </p>
              </li>
              <li>
                <div className="lp-choose" aria-hidden="true">
                  <div>
                    {PICKS.map(([src, n]) => (
                      <span key={src} className={n ? "on" : undefined}>
                        <img src={src} alt="" loading="lazy" />
                        {n > 0 && <b>{n}</b>}
                      </span>
                    ))}
                    <em>สร้าง QR</em>
                  </div>
                </div>
                <h3>เลือกรูป แล้วสร้าง QR</h3>
                <p>
                  เลือกกรอบ โทนสี ใส่โลโก้และสีของงาน <span>การ์ดเสร็จในไม่กี่วินาที</span>
                </p>
              </li>
              <li>
                <div className="lp-get">
                  <Phone kind={KINDS[0]} />
                </div>
                <h3>แขกสแกน รับรูปเลย</h3>
                <p>
                  ไม่ต้องลงแอป ไม่ต้องสมัคร บันทึกลงเครื่อง<span>หรือส่งต่อทาง LINE</span>
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section id="try" className="lp-try">
          <div className="lp-wrap lp-two">
            <div>
              <h2>ลองเป็นแขกดู</h2>
              <div className="lp-scan">
                <p className="lp-sub">
                  เปิดกล้องมือถือแล้วสแกน QR นี้ <span>จะเห็นหน้าเดียวกับที่แขกเห็นในงาน</span>
                </p>
                <ScanMe />
                <p>
                  อ่านหน้านี้บนมือถืออยู่?
                  <a href={SAMPLE_CARD}>เปิดการ์ดตัวอย่าง</a>
                </p>
              </div>
              {/* On a phone there is nothing to scan with, so the card opens with a tap. */}
              <div className="lp-tap">
                <p className="lp-sub">
                  แตะเพื่อเปิดการ์ดตัวอย่าง <span>นี่คือหน้าที่แขกของคุณจะเห็น</span>
                </p>
                <Go href={SAMPLE_CARD}>เปิดการ์ดตัวอย่าง</Go>
              </div>
            </div>
            <Phone kind={KINDS[0]} />
          </div>
        </section>

        <section id="everyone" className="lp-rise">
          <div className="lp-wrap">
            <h2>
              <span>งานแบบไหน</span> <span>ใครก็ใช้ได้</span>
            </h2>
            <p className="lp-sub">
              มีกล้องหรือมือถือก็เริ่มได้ <span>ไม่ต้องเป็นช่างภาพ</span>
            </p>
            <ul className="lp-people">
              {PEOPLE.map((p) => (
                <li key={p.who}>
                  <img src={p.photo} alt="" loading="lazy" />
                  <div>
                    <small>{p.who}</small>
                    <h3>{p.gain}</h3>
                    <p>{p.how}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="price" className="lp-white lp-fade">
          <div className="lp-wrap">
            <h2>จ่ายเป็นงาน ไม่มีรายเดือน</h2>
            <p className="lp-sub">ลองจนพอใจก่อน แล้วค่อยเปิดงานจริง</p>
            <ul className="lp-plans">
              {PLANS.map((p) => (
                <li key={p.name} className={p.main ? "main" : undefined}>
                  <h3>
                    {p.name}
                    {p.main && <em>แนะนำ</em>}
                  </h3>
                  <p className="lp-price">
                    {p.price} <small>{p.per}</small>
                  </p>
                  <ul>
                    {p.points.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  <a href={START}>{p.go}</a>
                </li>
              ))}
            </ul>
            <ul className="lp-more">
              <li>
                <b>
                  เหมา 5 งาน <i>฿1,490</i>
                </b>
                ตกงานละ ฿298 ใช้ได้ภายใน 12 เดือน
              </li>
              <li>
                <b>
                  งานบริษัท <i>เริ่ม ฿1,500</i>
                </b>
                กรอบโลโก้บริษัท ซ่อนชื่อ Phodee อัลบั้มเก็บ 90 วัน
              </li>
            </ul>
          </div>
        </section>

        <section id="faq" className="lp-wrap lp-faq">
          <h2>คำถามที่พบบ่อย</h2>
          <div>
            {FAQ.map(([q, a], i) => (
              <details key={q} open={i === 0}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-end lp-rise">
          <div className="lp-wrap">
            <div>
              <h2>
                <span>งานหน้า</span> <span>ให้แขกได้รูปทันที</span>
              </h2>
              <p className="lp-sub">
                {LINE_ID ? "มีคำถามหรือเป็นงานบริษัท ทัก LINE ได้เลย" : "ทำการ์ดใบแรกได้ในไม่กี่นาที ไม่ต้องใช้บัตรเครดิต"}
              </p>
            </div>
            <div className="lp-both">
              <Go href={START}>ทำการ์ดใบแรกฟรี</Go>
              {LINE_ID && (
                <a className="lp-line" href={`https://line.me/R/ti/p/${encodeURIComponent(LINE_ID)}`}>
                  ทัก LINE {LINE_ID}
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap">
          <a className="lp-logo" href="/">
            Phodee<i>.</i>
          </a>
          <nav aria-label="ลิงก์ท้ายหน้า">
            <a href="/get">รับรูปจากรหัสใต้การ์ด</a>
            <a href="/album">เปิดอัลบั้ม</a>
            <a href="/manual">คู่มือ</a>
          </nav>
          <p>© {new Date().getFullYear()} Phodee · รูปในหน้านี้เป็นภาพประกอบ ไม่ใช่รูปจากงานของลูกค้า</p>
        </div>
      </footer>
    </div>
  );
}
