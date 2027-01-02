import { useEffect, useRef, useState } from "react";
import { TryCard, type Kind } from "./TryCard";
import { LEGAL_READY } from "./lib/operator";
import { lineLink, type Offer } from "./lib/offer";
import { HOME } from "./lib/pages";
import { SIGNED_IN } from "./lib/signed-in";
import { useOffer } from "./lib/useOffer";
import "./landing.css";

const START = "/studio";
const SAMPLE_CARD = "/p/sample";
/** Phodee's price for one Signature event, in baht. */
const FEE = 390;


/** One example for each kind of event. Photos are illustrations, not customers' events. */
const KINDS: Kind[] = [
  { id: "wedding", name: "งานแต่ง", title: "มิ้นท์ & ต้น", date: "14 ก.พ. 2027", colour: "#0F1B33", look: { style: "garden-strip", paper: "" } },
  { id: "grad", name: "รับปริญญา", title: "บัณฑิต 2027", date: "12 มี.ค. 2027", colour: "#5B1220", look: { style: "scrap-strip", paper: "" } },
  { id: "corp", name: "งานบริษัท", title: "ปีใหม่ 2027", date: "8 ม.ค. 2027", colour: "#141414", look: { style: "film-strip", paper: "" } },
  { id: "party", name: "ปาร์ตี้", title: "HBD ข้าวหอม", date: "5 มิ.ย. 2027", colour: "#1C2E24", look: { style: "pop-strip", paper: "" } },
];
const photosOf = (id: string, places = [1, 2, 3]) => places.map((n) => `/landing/${id}-${n}.jpg`);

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

/** The album of the whole event as guests see it: the cover on top, the photos under it. */
const Album = ({ kind }: { kind: Kind }) => {
  const [a, b, c, cover] = photosOf(kind.id, [2, 3, 1, 4]);
  return (
    <div className="lp-phone lp-album" aria-hidden="true">
      <div>
        <p>
          <img src={cover} alt="" />
          <b>{kind.title}</b>
          <small>{kind.date}</small>
        </p>
        <div>
          {[a, b, c, cover].map((src) => (
            <img key={src} src={src} alt="" />
          ))}
        </div>
      </div>
    </div>
  );
};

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

/** The three ways to work. The numbers stand beside their tabs in the picture of the Studio. */
const STEPS = [
  { what: "Backdrop", how: "ถ่ายแล้วรูปขึ้นอัลบั้มทันที แขกเลือกเก็บเอง" },
  { what: "บรรยากาศ", how: "ถ่ายไปเรื่อยๆ แล้วเลือกรูปที่จะปล่อยให้แขกเห็น" },
  { what: "Photobooth", how: "เลือกรูปมาแต่งเป็นการ์ด หรือเปิดอัตโนมัติให้ทำเอง แล้วให้แขกสแกน QR" },
];

const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;

const PEOPLE = [
  { photo: "/landing/party-2.jpg", who: "จัดงานเอง", gain: "มือถือเครื่องเดียวก็เริ่มได้", how: "วันเกิด ทริปกับเพื่อน หรืองานแต่ง ทำการ์ดแล้วส่งเข้า LINE หรือให้แขกสแกนก็ได้" },
  { photo: "/landing/brand-3.jpg", who: "ร้านและแบรนด์", gain: "โลโก้คุณอยู่บนการ์ด", how: "ลูกค้าเก็บรูปไว้และส่งต่อให้เพื่อน ชื่อร้านก็ไปด้วย" },
  { photo: "/landing/corp-2.jpg", who: "บริษัทและทีมจัดงาน", gain: "การ์ดทั้งงานอยู่ในลิงก์เดียว", how: "ส่งลิงก์อัลบั้มครั้งเดียว ไม่ต้องไล่ส่งรูปทีละคน" },
  { photo: "/landing/event-3.jpg", who: "ช่างภาพ", gain: "แขกได้การ์ดก่อนกลับบ้าน", how: "ใช้กล้องเดิม ถ่ายตามปกติ รูปขึ้นระบบเอง" },
];

export const plansOf = (o: Offer) => [
  o.firstFree
    ? {
        name: "งานแรก",
        price: "ฟรี",
        per: "ใช้กับงานจริงได้เลย",
        points: [`${o.firstPhotos} รูป ใช้ได้ทุกเครื่องมือ`, "การ์ดมีแค่ชื่อ Phodee เล็กๆ ที่ขอบล่าง", `อัลบั้มเก็บ ${o.trialDays} วัน`, `งานต่อไปลองฟรีได้ ${o.trialPhotos} รูป`],
        go: "ทำการ์ดใบแรกฟรี",
      }
    : {
        name: "ทดลอง",
        price: "ฟรี",
        per: "ไม่จำกัดเวลา",
        points: ["ใช้ได้ทุกเครื่องมือ", `${o.trialPhotos} รูปต่องาน`, "การ์ดมีคำว่า “ตัวอย่าง”", `อัลบั้มเก็บ ${o.trialDays} วัน`],
        go: "ทำการ์ดใบแรกฟรี",
      },
  { name: "Signature", price: baht(FEE), per: "ต่องาน", points: ["รูปและแขกไม่จำกัด", "การ์ดมีแค่ชื่อของคุณหรือร้าน", "อัลบั้มเก็บ 30 วัน"], main: true },
  { name: "Brand", price: "฿590", per: "ต่องาน", points: ["ทุกอย่างใน Signature", "ปุ่มให้ติดต่อหรือจองคิวคุณ บนหน้ารับรูป", "อัลบั้มเก็บ 90 วัน"] },
];

export const faqOf = (o: Offer) => [
  ...(o.firstFree
    ? [["ใช้ฟรีกับงานจริงได้ไหม", `ได้ งานแรกของทุกบัญชีฟรี ${o.firstPhotos} รูป ใช้กับงานจริงได้เลย การ์ดมีแค่ชื่อ Phodee เล็กๆ ที่ขอบล่าง ถ้าวันงานถ่ายเกินก็ไม่หยุดกลางคัน งานต่อไปลองฟรีได้ ${o.trialPhotos} รูป แล้วค่อยเลือกว่าจะเปิดงานจริงไหม`]]
    : []),
  ["ใช้มือถือถ่ายได้ไหม", "ได้ เข้า Studio ด้วยมือถือแล้วถ่ายได้เลย มีมือถือเครื่องเดียวกับอินเทอร์เน็ตก็เริ่มได้"],
  ["ไม่ใช่ช่างภาพ จะใช้เป็นไหม", "ใช้ได้ ตั้งชื่องาน ถ่ายรูป แตะเลือกรูปที่ชอบ แล้วบันทึกไว้เอง ส่งให้เพื่อน หรือให้แขกสแกน QR อยากรู้ว่าง่ายแค่ไหน ลองทำการ์ดในหน้านี้ก่อนได้โดยไม่ต้องสมัคร"],
  ["ถ้ามีกล้อง ใช้กับรุ่นไหนได้บ้าง", "กล้องที่ส่งรูปเข้าโฟลเดอร์บนคอมได้ ไม่ว่าจะผ่านสาย Wi-Fi หรือโปรแกรมของกล้อง เปิด Phodee ด้วย Chrome หรือ Edge แล้วรูปใหม่จะขึ้นให้เอง"],
  ["พิมพ์รูปให้แขกได้ไหม", "ตอนนี้ยังสั่งพิมพ์จาก Phodee ไม่ได้ แต่บันทึกการ์ดเป็นรูป แล้วพิมพ์จากเครื่องพิมพ์ที่มีหรือส่งร้านอัดรูปได้"],
  ["ใครเห็นรูปในงานบ้าง", "แขกที่มี QR หรือลิงก์ของงานจะเห็นอัลบั้มของงานนั้น รูป Backdrop ขึ้นให้เห็นทันทีที่ถ่าย รูปบรรยากาศเห็นเฉพาะรูปที่คุณปล่อย เว้นแต่คุณเปิดปล่อยอัตโนมัติ ส่วน Photobooth เห็นเฉพาะการ์ดที่ทำแล้ว รูปไหนไม่อยากให้เห็น ซ่อนได้ Phodee ไม่สแกนใบหน้าแขก"],
  ["รูปเก็บไว้นานแค่ไหน", `งานฟรี ${o.trialDays} วัน Signature 30 วัน Brand และงานบริษัท 90 วัน เมื่อครบกำหนดรูปจะถูกลบเอง`],
  ["ใส่โลโก้ของเจ้าภาพได้ไหม", "ได้ ใส่โลโก้และเลือกสีของงานได้ตั้งแต่ตอนทดลอง ถ้าต้องการซ่อนชื่อ Phodee บนหน้าแขกด้วย ให้เลือกแพ็กเกจงานบริษัท"],
];

export function Landing() {
  const offer = useOffer();
  const [inside, setInside] = useState(false);
  useEffect(() => {
    try {
      setInside(localStorage.getItem(SIGNED_IN) === "1");
    } catch {}
  }, []);
  const first = KINDS[0];
  const [kind, setKind] = useState(first);
  useEffect(() => {
    document.title = HOME.title;
    // The page is drawn after the browser looked for the part named in the address, so go there now.
    const part = window.location.hash.slice(1);
    if (part) document.getElementById(part)?.scrollIntoView({ behavior: "instant" });
    // Fetch the other examples once the page is idle, so switching kinds shows no blank frames.
    const t = window.setTimeout(() => KINDS.forEach((k) => photosOf(k.id, [1, 2, 3, 4]).forEach((src) => (new Image().src = src))), 1500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="lp">
      <header className="lp-wrap lp-nav">
        <a className="lp-logo" href="/">
          Phodee<i>.</i>
        </a>
        <nav aria-label="เมนู">
          <a className="wide" href="#make">แบบการ์ด</a>
          <a className="wide" href="#how">วิธีทำงาน</a>
          <a className="wide" href="#try">ลองสแกน QR</a>
          <a href="#price">ราคา</a>
          <a className="wide" href="#faq">คำถาม</a>
          <a className="lp-in" href={START}>{inside ? "กลับเข้า Studio" : "เข้า Studio"}</a>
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
              <span>ถ่ายแล้วแขกสแกน QR รับรูปได้ทันที</span> <span>คัดรูป แต่งรูป ทำการ์ด ครบใน <b>Phodee Studio</b></span>
            </p>
            {/* The first thing to do changes this picture, and the card below, without leaving the page. */}
            <div className="lp-start">
              <p id="lp-which">งานของคุณเป็นแบบไหน</p>
              <div className="lp-kinds" role="group" aria-labelledby="lp-which">
                {KINDS.map((k) => (
                  <button key={k.id} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>
                    {k.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <div className="lp-scene">
              <img src={`/landing/${kind.id}-1.jpg`} alt={`ภาพประกอบ ${kind.name}`} />
              <Card kind={kind} />
              <Album kind={kind} />
            </div>
          </div>
        </section>

        <TryCard
          kind={kind}
          inside={inside}
          go={(onClick) => (
            <Go href={START} onClick={onClick}>
              {inside ? "กลับเข้า Studio" : "ทำต่อใน Studio ฟรี"}
            </Go>
          )}
        />

        {/* The Studio itself, so nobody is surprised to find a place to work behind the button. */}
        <section id="how" className="lp-white">
          <div className="lp-wrap">
            <h2>
              <span>ทุกอย่างทำในที่เดียว</span> <span>Phodee Studio</span>
            </h2>
            <p className="lp-sub">
              <span>เปิดบนเว็บได้เลย ไม่ต้องลงโปรแกรม</span> <span>ใช้ได้ทั้งคอม มือถือ และ iPad</span>
            </p>
            {/* The years and jobs are the photographer's, not events done with Phodee. */}
            <p className="lp-proof">
              <span>ออกแบบจากประสบการณ์ช่างภาพ</span> <span>มากกว่า <mark>20 ปี</mark></span> <span>ผลงานมากกว่า <mark>1,500 งาน</mark></span>
            </p>
            <div className="lp-studio">
              <picture>
                <source media="(max-width: 699px)" srcSet="/landing/studio-phone.webp" width={720} height={1440} />
                <img src="/landing/studio.webp" width={1600} height={925} alt="หน้าจอ Phodee Studio สีเข้ม มีแท็บ Backdrop บรรยากาศ และ Photobooth รูปจากงานให้เลือก และการ์ดที่กำลังแต่ง" loading="lazy" />
              </picture>
              {STEPS.map((s, i) => (
                <b key={s.what} aria-hidden="true">
                  {i + 1}
                </b>
              ))}
            </div>
            <ol className="lp-steps">
              {STEPS.map((s, i) => (
                <li key={s.what}>
                  <b aria-hidden="true">{i + 1}</b>
                  <div>
                    <h3>{s.what}</h3>
                    <p>{s.how}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="lp-team">
              <span>เลือกแบบเดียวหรือทั้งสามแบบในงานเดียวก็ได้</span> <span>มีผู้ช่วยก็ให้สแกน QR เข้างานได้เลย ไม่ต้องสมัคร</span>
            </p>
            <a className="lp-in lp-enter" href={START}>
              {inside ? "กลับเข้า Studio" : "เข้า Studio ฟรี"}
            </a>
          </div>
        </section>

        <section id="try" className="lp-try">
          <div className="lp-wrap lp-two">
            <div>
              <h2 className="lp-far">ลองสแกน QR ดู</h2>
              <h2 className="lp-near">ลองเปิดการ์ดดู</h2>
              <div className="lp-scan">
                <p className="lp-sub">
                  เปิดกล้องมือถือแล้วสแกน QR นี้ <span>จะเห็นหน้าเดียวกับที่คนรับการ์ดเห็น</span>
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
                  แตะเพื่อเปิดการ์ดตัวอย่าง <span>นี่คือหน้าที่คนรับการ์ดจะเห็น</span>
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
            <p className="lp-sub">{offer.firstFree ? "งานแรกฟรี ชอบแล้วค่อยจ่ายตั้งแต่งานที่สอง" : "ลองจนพอใจก่อน แล้วค่อยเปิดงานจริง"}</p>
            <ul className="lp-plans">
              {plansOf(offer).map((p) => (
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
                  {p.go && <a href={START}>{inside ? "กลับเข้า Studio" : p.go}</a>}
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
            {faqOf(offer).map(([q, a], i) => (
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
                <span>โมเมนต์ถัดไป</span> <span>ทำเป็นการ์ดกัน</span>
              </h2>
              <p className="lp-sub">
                {offer.line ? "มีคำถามหรือเป็นงานบริษัท ทัก LINE ได้เลย" : "เปิด Studio บนเว็บ ทำการ์ดใบแรกได้ในไม่กี่นาที"}
              </p>
            </div>
            <div className="lp-both">
              <Go href={START}>{inside ? "กลับเข้า Studio" : "ทำการ์ดใบแรกฟรี"}</Go>
              {offer.line && (
                <a className="lp-line" href={lineLink(offer.line)}>
                  ทัก LINE {offer.line}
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
            {LEGAL_READY && <a href="/privacy">ความเป็นส่วนตัว</a>}
            {LEGAL_READY && <a href="/terms">ข้อตกลง</a>}
          </nav>
          <p>© {new Date().getFullYear()} Phodee · รูปในหน้านี้เป็นภาพประกอบ ไม่ใช่รูปจากงานของลูกค้า</p>
        </div>
      </footer>
    </div>
  );
}
