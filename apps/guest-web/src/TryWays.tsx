import { useEffect, useState } from "react";
import { TryCard, type Kind } from "./TryCard";
import "./try-ways.css";

const WAYS = [
  ["backdrop", "Backdrop"],
  ["roam", "บรรยากาศ"],
  ["booth", "Photobooth"],
] as const;
/** Moments that are chosen before guests see them. */
const CANDID = ["ceremony_01_rod_nam_sang", "ceremony_04_parents_blessing", "reception_04_first_dance", "reception_02_cake_cutting", "afterparty_02_friends_toast", "reception_05_bouquet_toss"].map((n) => `/demo-photos/thumbs/${n}.jpg`);
const photosOf = (kind: Kind) => [2, 3, 4, 1].map((n) => `/landing/${kind.id}-${n}.jpg`);
const CELLS = 4;

/** The guests' album filling up, newest first. */
const GuestPhone = ({ kind, photos }: { kind: Kind; photos: string[] }) => (
  <div className="tw-guest">
    <p role="status">
      มือถือแขก <b>เห็น {photos.length} รูป</b>
    </p>
    <div className="lp-phone lp-album" aria-hidden="true">
      <div>
        <p>
          <img src={`/landing/${kind.id}-1.jpg`} alt="" loading="lazy" />
          <b>{kind.title}</b>
          <small>{kind.date}</small>
        </p>
        <div>
          {photos.map((src) => (
            <img key={src} className="new" src={src} alt="" />
          ))}
          {Array.from({ length: Math.max(0, CELLS - photos.length) }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** Press the shutter, and the photo is with the guests. */
function Backdrop({ kind }: { kind: Kind }) {
  const all = photosOf(kind);
  const [shot, setShot] = useState(1);
  const over = shot >= all.length;
  return (
    <div className="tw-two">
      <div>
        <h3>ถ่ายแล้วขึ้นมือถือแขกเอง</h3>
        <p className="lp-sub">ลองกดชัตเตอร์ แล้วดูอัลบั้มของแขก</p>
        <div className="tw-view">
          <img src={all[shot % all.length]} alt={`ภาพในกล้อง ${kind.name}`} loading="lazy" />
          <i aria-hidden="true" />
        </div>
        <button type="button" className="tw-btn" onClick={() => setShot(over ? 1 : shot + 1)}>
          {over ? "เริ่มใหม่" : "กดชัตเตอร์"}
        </button>
      </div>
      <GuestPhone kind={kind} photos={all.slice(0, shot).reverse()} />
    </div>
  );
}

/** Choose first; only what is released reaches the guests. */
function Roam({ kind }: { kind: Kind }) {
  const all = kind.id === "wedding" ? CANDID : photosOf(kind);
  const [picked, setPicked] = useState<string[]>([]);
  const [out, setOut] = useState<string[]>([]);
  const waiting = picked.filter((x) => !out.includes(x));
  const over = out.length === all.length;
  return (
    <div className="tw-two">
      <div>
        <h3>เลือกก่อน แล้วค่อยให้แขกเห็น</h3>
        <p className="lp-sub">แตะรูปที่ชอบ แล้วกดปล่อย</p>
        <div className="tw-pick" role="group" aria-label="รูปที่ถ่ายมา">
          {all.map((src, i) => (
            <button key={src} type="button" disabled={out.includes(src)} aria-pressed={picked.includes(src)} aria-label={`รูปที่ ${i + 1}${out.includes(src) ? " ปล่อยแล้ว" : ""}`} onClick={() => setPicked((l) => (l.includes(src) ? l.filter((x) => x !== src) : [...l, src]))}>
              <img src={src} alt="" loading="lazy" />
              <b aria-hidden="true">{out.includes(src) ? "แขกเห็นแล้ว" : "✓"}</b>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="tw-btn"
          disabled={!waiting.length && !over}
          onClick={() => {
            if (over) setPicked([]);
            setOut(over ? [] : [...waiting].reverse().concat(out));
          }}
        >
          {over ? "เริ่มใหม่" : waiting.length ? `ปล่อย ${waiting.length} รูป` : "เลือกรูปก่อน"}
        </button>
      </div>
      <GuestPhone kind={kind} photos={out} />
    </div>
  );
}

/** The three ways to work, each to play with before signing up. */
export function TryWays(props: Parameters<typeof TryCard>[0]) {
  const { kind } = props;
  const [way, setWay] = useState<(typeof WAYS)[number][0]>("backdrop");
  // Back from the example card, or from a card someone shared: straight to the cards.
  useEffect(() => {
    if (window.location.hash !== "#card") return;
    setWay("booth");
    document.getElementById("make")?.scrollIntoView({ behavior: "instant" });
  }, []);
  return (
    <section id="make" className="lp-make lp-rise">
      <div className="lp-wrap">
        <h2>
          <span>งานเดียว</span> <span>ถ่ายได้ 3 แบบ</span>
        </h2>
        <p className="lp-sub">
          <span>เลือกแบบเดียวหรือครบทุกแบบก็ได้</span> <span>ลองเล่นได้เลย ไม่ต้องสมัคร</span>
        </p>
        <div className="tw-tabs" role="group" aria-label="แบบการถ่าย">
          {WAYS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={way === id} onClick={() => setWay(id)}>
              {name}
            </button>
          ))}
        </div>
        {/* A new kind of event starts over with its own photos. */}
        {way === "backdrop" && <Backdrop key={kind.id} kind={kind} />}
        {way === "roam" && <Roam key={kind.id} kind={kind} />}
        {/* Always there: it keeps the kind and the design chosen for the first event. */}
        <div hidden={way !== "booth"}>
          <TryCard {...props} />
        </div>
      </div>
    </section>
  );
}
