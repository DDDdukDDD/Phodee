import { useEffect, useRef, useState } from "react";
import { Home } from "./Home";
import { Back } from "./Back";
import { MakeOwn } from "./MakeOwn";
import { albumUrl, type Album } from "./CloudAlbum";
import { savePicture, sendPicture } from "./lib/picture";
import { legalReady } from "./lib/offer";
import { useOffer } from "./lib/useOffer";
import { accentStyle, bookingLink, loadPhotoLook, thaiDate, type EventLook } from "./lib/guest";

const RETRIES = 12;

const LegalLink = () =>
  legalReady(useOffer()) ? (
    <p className="small mute">
      <a href="/privacy">ความเป็นส่วนตัวและการขอลบรูป</a>
    </p>
  ) : null;

/** `sample`: the example card from the home page, described here instead of by the API. */
export function GuestPhoto({ r2PublicUrl, uuid, sample }: { r2PublicUrl: string; uuid: string; sample?: EventLook }) {
  const [look, setLook] = useState<EventLook | "closed" | null>(sample || null);
  const [tries, setTries] = useState(0);
  const [img, setImg] = useState<"loading" | "waiting" | "ready" | "missing">("loading");
  const [file, setFile] = useState<File | "failed" | null>(null);
  const [note, setNote] = useState("");
  const timer = useRef(0);
  // Someone browsing the album can walk through it; someone who scanned a card sees their own photo.
  const browsing = new URLSearchParams(window.location.search).get("from") === "album";
  const [album, setAlbum] = useState<Album | null>(null);
  const eventId = look && look !== "closed" ? look.eventId : undefined;
  useEffect(() => {
    if (!browsing || !eventId) return;
    fetch(albumUrl(r2PublicUrl, eventId))
      .then((r) => (r.ok ? r.json() : null))
      .then(setAlbum)
      .catch(() => {});
  }, [browsing, eventId, r2PublicUrl]);

  const base = `${r2PublicUrl}/strips/${encodeURIComponent(uuid)}.jpg`;
  const src = tries ? `${base}?r=${tries}` : base;

  useEffect(() => {
    if (!sample) void loadPhotoLook(r2PublicUrl, uuid).then(setLook);
    return () => window.clearTimeout(timer.current);
  }, [r2PublicUrl, uuid, sample]);

  useEffect(() => {
    if (look && look !== "closed" && look.title) document.title = look.title;
  }, [look]);

  // Have the file in hand before the guest taps: Safari only opens the share sheet straight from a tap.
  useEffect(() => {
    if (img !== "ready") return;
    let gone = false;
    fetch(`${base}?save=1`)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => !gone && setFile(new File([b], `189_${uuid}.jpg`, { type: "image/jpeg" })))
      .catch(() => !gone && setFile("failed"));
    return () => {
      gone = true;
    };
  }, [img, base, uuid]);

  if (look === "closed") {
    return <Home title="รูปนี้ปิดแล้ว" note="ครบกำหนดเก็บรูปของงานนี้ กรุณาติดต่อเจ้าของงาน" />;
  }

  const onImgError = () => {
    if (tries >= RETRIES) return setImg("missing");
    setImg("waiting");
    timer.current = window.setTimeout(() => setTries((t) => t + 1), 2500);
  };

  const hand = async (how: (f: File) => Promise<string>) => setNote(file instanceof File ? await how(file) : "แตะค้างที่รูป แล้วเลือก “บันทึกรูปภาพ”");

  const at = album ? album.items.findIndex((x) => x.uuid === uuid) : -1;
  const turn = (to: number, label: string) =>
    album?.items[to] ? (
      <a className="txt" href={`/p/${album.items[to].uuid}?from=album`}>{label}</a>
    ) : (
      <span />
    );

  const title = look?.title || "รูปของคุณ";

  return (
    <main className="page photo" style={accentStyle(look?.themeAccent)}>
      {sample && <Back to="/#try" label="หน้าแรก" logo />}
      {!sample && browsing && look?.eventId && <Back to={`/album/${look.eventId}`} label="กลับอัลบั้ม" />}
      <header>
        {look?.logoUrl && <img src={look.logoUrl} alt={look.studioCredit || ""} />}
        <h1>{title}</h1>
        {look?.dateText && <div className="mute">{look.dateText}</div>}
      </header>
      <figure>
        {img === "missing" ? (
          <div>
            <p>ยังไม่พบรูปนี้</p>
            <button className="txt" onClick={() => { setImg("loading"); setTries((t) => t + 1); }}>ลองอีกครั้ง</button>
          </div>
        ) : (
          <>
            {img === "waiting" && <p className="mute" role="status">รูปกำลังเดินทางมาจากหน้างาน หน้านี้จะแสดงให้เอง</p>}
            <img src={src} hidden={img !== "ready"} alt={`รูปของคุณจากงาน ${title}`} onLoad={() => setImg("ready")} onError={onImgError} />
          </>
        )}
      </figure>
      <section className="act">
        {at >= 0 && (
          <nav className="turn" aria-label="รูปอื่นในอัลบั้ม">
            {turn(at - 1, "‹ ก่อนหน้า")}
            <span className="mute">{at + 1} จาก {album!.items.length}</span>
            {turn(at + 1, "ถัดไป ›")}
          </nav>
        )}
        <button className="go" onClick={() => void hand(savePicture)} disabled={img !== "ready" || file === null}>
          {img === "ready" && file === null ? "กำลังเตรียมรูป" : "บันทึกรูป"}
        </button>
        <button className="go quiet" disabled={img !== "ready" || file === null} onClick={() => void hand(sendPicture)}>
          {window.matchMedia("(pointer: coarse)").matches ? "ส่งรูปเข้า LINE / แอปอื่น" : "คัดลอกรูปไปวางใน LINE"}
        </button>
        <div className="links">
          {look?.eventId && !browsing && <a className="txt" href={`/album/${look.eventId}?photo=${encodeURIComponent(uuid)}`}>ดูรูปทั้งงาน</a>}
        </div>
        <p className="small mute" role="status">
          {note || (sample ? "การ์ดตัวอย่างจาก Phodee" : look?.expiresAt ? `เก็บรูปไว้ให้ถึง ${thaiDate(look.expiresAt)}` : "")}
        </p>
        {bookingLink(look) && (
          <a className="go quiet booking" href={bookingLink(look)} target="_blank" rel="noreferrer">
            ติดต่อหรือจองคิวกับ {look?.studioCredit || "เจ้าของงานนี้"}
          </a>
        )}
        {sample && (
          <a className="go quiet booking" href="/studio">
            ทำการ์ดแบบนี้ให้งานของคุณ
          </a>
        )}
        {!sample && look?.plan !== "company" && <MakeOwn />}
        {!sample && (
          <details className="about">
            <summary className="small mute">รหัสรูปและการขอลบรูป</summary>
            <p className="small mute">
              รหัสรูป {uuid}
              <br />
              {look?.pdpaEnabled && "คนที่มีลิงก์หรือ QR ของรูปนี้เปิดดูได้ "}อยากให้ลบรูป ติดต่อคนที่ส่งรูปนี้ให้คุณ
            </p>
            <LegalLink />
          </details>
        )}
      </section>
    </main>
  );
}
