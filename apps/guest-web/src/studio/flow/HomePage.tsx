import { useState } from "react";
import type { StudioEvent } from "../api";
import type { SampleKind } from "../Samples";
import { Sheet } from "./parts";
import { dutiesOf, isoDate, kindsText, large, MONTHS, num, small, stageOf, whenText, type Stage } from "./words";

const SAMPLES: [SampleKind, string, string, string][] = [
  ["wedding", "งานแต่ง", small("ceremony_05_petal_aisle"), "/cards/wedding.jpg"],
  ["school", "รับปริญญา", "/cards/grad-photo.jpg", "/cards/grad.jpg"],
  ["company", "งานบริษัท", small("afterparty_02_friends_toast"), "/cards/corp.jpg"],
  ["party", "ปาร์ตี้", small("afterparty_01_sunglasses"), "/cards/party.jpg"],
];
const Samples = ({ onTry }: { onTry: (k: SampleKind) => void }) => (
  <div className="grid">
    {SAMPLES.map(([k, name, pic, card]) => (
      <button key={k} type="button" className="ev smp" onClick={() => onTry(k)}>
        <span className="pic"><img src={pic} alt="" /></span>
        <span className="crd"><img src={card} alt="" /></span>
        <span className="lb">
          <b>{name}</b>
          <span className="sm">ลองทำการ์ด</span>
        </span>
      </button>
    ))}
  </div>
);

/** The cover, else the newest photo. An event with neither keeps a plain ground. */
const face = (e: StudioEvent, big = false) => (e.archivedAt ? "" : e.coverUrl || (big && e.photoFullUrl) || e.photoUrl || "");

const TABS: [Exclude<Stage, "today">, string][] = [
  ["next", "กำลังจะถึง"],
  ["wait", "รอส่งงาน"],
  ["sent", "ส่งแล้ว"],
];
const SAID: Record<Stage, string> = { today: "วันนี้", next: "", wait: "ยังไม่ได้ส่ง", sent: "ส่งแล้ว" };

export function HomePage(props: { events: StudioEvent[]; owner: boolean; onOpen: (e: StudioEvent) => void; onNew: () => void; onTry: (k: SampleKind) => void }) {
  const { events, owner } = props;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("next");
  const [q, setQ] = useState("");
  const [more, setMore] = useState(20);
  const [trying, setTrying] = useState(false);
  if (!events.length) {
    return (
      <main className="home">
        <section className="today">
          <div className="tx">
            <h1>{owner ? "สร้างงานแรกของคุณ" : "ยังไม่มีงาน"}</h1>
            {owner ? <button type="button" className="go" onClick={props.onNew}>สร้างงาน</button> : <p className="mute">เจ้าของสร้างงานแล้วจะเห็นที่นี่</p>}
          </div>
          <div className="im"><img src={large("reception_04_first_dance")} alt="" /></div>
        </section>
        <section className="how">
          <div className="head">
            <h2>ทำงานกับ Phodee ง่ายๆ 3 ขั้น</h2>
            <p className="mute">มีช่างหลายคน ก็ชวนเข้างานเดียวกันได้ด้วย QR</p>
          </div>
          <ol>
            <li>
              <span className="hp h1p"><img src={small("editorial_05_floral_arch")} alt="" /><b>มิ้นท์ & ต้น</b></span>
              <div><h3><i className="no">1</i>สร้างงาน</h3><p className="mute">ใส่ชื่อ วันที่ และรูปปก</p></div>
            </li>
            <li>
              <span className="hp h2p">{["backdrop_01_couple_classic", "backdrop_04_bridesmaids", "backdrop_06_besties_trio"].map((n) => <img key={n} src={small(n)} alt="" />)}</span>
              <div><h3><i className="no">2</i>ต่อกล้อง</h3><p className="mute">หรือใช้มือถือ ถ่ายแล้วรูปเข้ามาเอง</p></div>
            </li>
            <li>
              <span className="hp h3p"><img src={small("backdrop_02_couple_heart")} alt="" /><i><QrMark /></i></span>
              <div><h3><i className="no">3</i>แขกสแกน QR</h3><p className="mute">เลือกเก็บรูปที่ชอบลงเครื่อง</p></div>
            </li>
          </ol>
        </section>
        <div className="head nx">
          <h2><span>อยากเห็นของจริงก่อน</span> <span>ลองเล่นงานตัวอย่างได้เลย</span></h2>
          <p className="mute">ไม่ปนกับงานจริง</p>
        </div>
        <Samples onTry={props.onTry} />
      </main>
    );
  }

  const day = (e: StudioEvent) => isoDate(e.dateText);
  const early = (a: StudioEvent, b: StudioEvent) => (day(a) || "9999").localeCompare(day(b) || "9999");
  const late = (a: StudioEvent, b: StudioEvent) => day(b).localeCompare(day(a));
  const now = events.filter((e) => stageOf(e) === "today");
  const next = events.filter((e) => stageOf(e) === "next").sort(early);
  const lead = now[0] || next[0] || null;
  const words = q.trim().toLowerCase();
  const group = (t: Stage) => events.filter((e) => stageOf(e) === t);
  const list = words
    ? events.filter((e) => `${e.name} ${e.kindName || ""} ${kindsText(e)} ${e.dateText}`.toLowerCase().includes(words)).sort(late)
    : tab === "next"
      ? next.filter((e) => e !== lead) // That one is already the large picture above.
      : group(tab).sort(late);
  const tiles = !words && tab === "next" ? list.slice(0, 4) : [];
  const rows = list.slice(tiles.length, tiles.length + more);
  /** The only event so far is the large picture: the room below it shows what can be tried. */
  const alone = !words && tab === "next" && events.length === 1 && lead;
  const left = list.length - tiles.length - rows.length;
  const month = (e: StudioEvent) => day(e).slice(0, 7);
  const cover = lead ? face(lead, true) : "";
  return (
    <main className="home">
      {lead ? (
        <section className="today">
          <div className="tx">
            <p className="sunny" style={{ fontWeight: 700 }}>{now.length ? `วันนี้${now.length > 1 ? ` ${now.length} งาน` : ""}` : `งานถัดไป ${whenText(lead)}`}</p>
            <h1>{lead.name}</h1>
            <p className="mute">{kindsText(lead)}</p>
            <div className="row">
              <button type="button" className="go" onClick={() => props.onOpen(lead)}>{now.length ? "เริ่มงานนี้" : "เปิดงานนี้"}</button>
              {now[1] && (
                <button type="button" className="pill" style={{ marginTop: 8, minHeight: 52 }} onClick={() => props.onOpen(now[1])}>อีกงาน: {now[1].name}</button>
              )}
            </div>
          </div>
          <div className="im"><img src={cover || large(dutiesOf(lead)[0] === "roam" ? "ceremony_03_wai_garlands" : "reception_04_first_dance")} alt="" /></div>
        </section>
      ) : (
        <section className="today">
          <div className="tx">
            <h1>ยังไม่มีงานที่กำลังจะถึง</h1>
            {owner && <button type="button" className="go" onClick={props.onNew}>สร้างงาน</button>}
          </div>
          <div className="im"><img src={large("reception_04_first_dance")} alt="" /></div>
        </section>
      )}
      <div className="bar2">
        <nav className="tabs" aria-label="กลุ่มงาน">
          {TABS.map(([k, name]) => (
            <button key={k} type="button" aria-current={!words && k === tab ? "true" : undefined} onClick={() => (setTab(k), setQ(""), setMore(20))}>
              {name} <span className={`ct ${group(k).length ? k : ""}`}>{group(k).length}</span>
            </button>
          ))}
        </nav>
        {owner && lead && <button type="button" className="pill" onClick={props.onNew}>+ สร้างงาน</button>}
        <span className="sp" />
        {!alone && <button type="button" className="lnk" onClick={() => setTrying(true)}>งานตัวอย่าง</button>}
        <input type="text" className="qf" placeholder="ค้นหาชื่องาน" aria-label="ค้นหาชื่องาน" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {words && <p className="mute" style={{ margin: "12px 0" }}>พบ {num(list.length)} งาน</p>}
      {tiles.length > 0 && (
        <div className="grid list">
          {tiles.map((e) => (
            <button key={e.id} type="button" className="ev" onClick={() => props.onOpen(e)}>
              <span className="pic"><img src={face(e) || (window.innerWidth * window.devicePixelRatio > 1800 ? large : small)(dutiesOf(e)[0] === "roam" ? "ceremony_03_wai_garlands" : dutiesOf(e)[0] === "booth" ? "backdrop_06_besties_trio" : "editorial_05_floral_arch")} alt="" loading="lazy" /></span>
              <span className="lb">
                <b>{e.name}</b>
                <span className="sm">{whenText(e)} · {dutiesOf(e).length > 1 ? `${dutiesOf(e).length} แบบ` : kindsText(e)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {rows.map((e, i) => {
        const m = month(e);
        const head = m !== (i ? month(rows[i - 1]) : "-");
        const stage = stageOf(e);
        return (
          <div key={e.id}>
            {head && (
              <h3 className="mon">
                {m ? `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` : "ยังไม่ใส่วันที่"} <span>{list.filter((x) => month(x) === m).length} งาน</span>
              </h3>
            )}
            <button type="button" className="rw" onClick={() => props.onOpen(e)}>
              <span className="pic">{face(e) && <img src={face(e)} alt="" loading="lazy" />}</span>
              <b>{e.name}</b>
              <span className="mute kd">{kindsText(e)}</span>
              <span className="dt">{whenText(e)}</span>
              <span className={`stt ${stage}`}>{e.archivedAt ? "ลบรูปแล้ว" : SAID[stage]}</span>
            </button>
          </div>
        );
      })}
      {left > 0 && (
        <div style={{ marginTop: 16 }}>
          <button type="button" className="pill wide" onClick={() => setMore(more + 20)}>ดูอีก {Math.min(20, left)} งาน จากที่เหลือ {left}</button>
        </div>
      )}
      {words && !list.length && <p className="box">ไม่มีงานชื่อนี้ ลองพิมพ์ชื่อลูกค้าหรือเดือน</p>}
      {alone && (
        <>
          <div className="head nx">
            <h2>ลองเล่นงานตัวอย่าง</h2>
            <p className="mute">ไม่ปนกับงานจริง</p>
          </div>
          <Samples onTry={props.onTry} />
        </>
      )}
      {!words && !list.length && lead && !alone && <p className="mute" style={{ margin: "18px 0" }}>{tab === "wait" ? "ไม่มีงานค้างส่ง" : tab === "sent" ? "งานที่ส่งแล้วจะอยู่ที่นี่" : "ไม่มีงานอื่นที่กำลังจะถึง"}</p>}
      {trying && (
        <Sheet label="งานตัวอย่าง" onClose={() => setTrying(false)}>
          <div className="stack">
            <h2>งานตัวอย่าง</h2>
            <p className="mute">ลองเล่นได้เต็มที่ ไม่ปนกับงานจริง</p>
            <Samples onTry={props.onTry} />
            <button type="button" className="pill wide" onClick={() => setTrying(false)}>ปิด</button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** A drawing that reads as a QR, not one to scan. */
const QrMark = () => (
  <svg viewBox="0 0 24 24" width="100%" fill="#0B1B2B" aria-hidden="true">
    <path d="M2 2h8v8H2zm2 2v4h4V4zM14 2h8v8h-8zm2 2v4h4V4zM2 14h8v8H2zm2 2v4h4v-4zM14 14h3v3h-3zM19 14h3v3h-3zM14 19h3v3h-3zM19 19h3v3h-3zM11 2h2v3h-2zM11 8h2v5h-2zM5 11h4v2H5zM15 11h2v2h-2zM19 11h3v2h-3zM11 16h2v2h-2zM11 20h2v2h-2z" />
  </svg>
);
