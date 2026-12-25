import { useEffect, useMemo, useState, type FormEvent } from "react";
import { composeStripInBrowser, DEFAULT_CLOUD_LAB, generateShortUuid, previewCard } from "../lib/canvasComposer";
import { parseEventDate } from "../lib/event-date";
import { getCloudTemplate } from "../lib/templates";
import { api, EVENT_KINDS, type EventKind, type StudioEvent } from "./api";
import { Invite, QrCode } from "./Invite";
import { Door } from "./SignIn";

/** The one screen between signing in and making a card. */
export function Welcome({ onDone }: { onDone: (event: StudioEvent, studioName: string) => void }) {
  const [f, setF] = useState({ studioName: "", eventName: "", dateText: "", kind: "wedding" as EventKind });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const text = (key: "studioName" | "eventName" | "dateText", max: number) => ({
    id: `setup-${key}`,
    value: f[key],
    maxLength: max,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [key]: e.target.value }),
  });
  const unread = Boolean(f.dateText.trim()) && parseEventDate(f.dateText) === null;

  const start = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api("/setup", "POST", f);
      onDone(d.event, d.studioName);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Door>
      <div>
        <h1>
          ตั้งค่า<mark>ครั้งเดียว</mark> แล้วเริ่มเลย
        </h1>
        <p className="mute">แก้ทีหลังได้ทุกอย่าง โลโก้และสีค่อยใส่ทีหลัง</p>
      </div>
      <form onSubmit={(e) => void start(e)}>
        <label className="field">
          ชื่อสตูดิโอ
          <input {...text("studioName", 80)} required autoFocus autoComplete="organization" placeholder="Mint Studio" />
          <span>แขกเห็นชื่อนี้ใต้รูป</span>
        </label>
        <label className="field">
          ชื่องานแรก
          <input {...text("eventName", 80)} required placeholder="งานแต่ง มิ้นท์ & ต้น" />
        </label>
        <label className="field">
          วันที่จัดงาน
          <input {...text("dateText", 40)} placeholder="14 กุมภาพันธ์ 2027" />
          {unread && <span className="bad">อ่านวันที่ไม่ออก ลองพิมพ์แบบ 14 กุมภาพันธ์ 2027</span>}
        </label>
        <div className="field">
          ประเภทงาน
          <div className="kinds-row" role="group" aria-label="ประเภทงาน">
            {EVENT_KINDS.map(([id, label]) => (
              <button type="button" key={id} aria-pressed={f.kind === id} onClick={() => setF({ ...f, kind: id })}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="tip">
          เริ่มแบบทดลองฟรี 50 รูปต่องาน การ์ดมีคำว่า “ตัวอย่าง” และอัลบั้มเก็บ 3 วัน เปิดงานจริงเมื่อพร้อม งานละ ฿390
        </p>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <button className="go next" disabled={busy || !f.studioName.trim() || !f.eventName.trim()}>
          {busy ? "กำลังสร้าง" : "ทำการ์ดใบแรก"}
        </button>
      </form>
    </Door>
  );
}

const SAMPLES: [string, string][] = [
  ["backdrop_01_couple_classic.jpg", "คู่บ่าวสาวหน้าซุ้มดอกไม้"],
  ["backdrop_02_couple_heart.jpg", "คู่บ่าวสาวทำมือรูปหัวใจ"],
  ["backdrop_03_family_four.jpg", "ครอบครัวสี่คน"],
  ["backdrop_04_bridesmaids.jpg", "เจ้าสาวกับเพื่อนเจ้าสาว"],
  ["backdrop_05_groomsmen.jpg", "เจ้าบ่าวกับเพื่อนเจ้าบ่าว"],
  ["backdrop_06_besties_trio.jpg", "เพื่อนสามคน"],
];

/** A real card with a working QR from sample photos. It is kept out of the album, the lists and the 50 photos. */
export function FirstCard({ event, onStudio }: { event: StudioEvent; onStudio: (to: "photos" | "settings") => void }) {
  const [picked, setPicked] = useState([0, 1, 2]);
  const [preview, setPreview] = useState("");
  const [made, setMade] = useState<{ image: string; link: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [inviting, setInviting] = useState(false);

  const input = useMemo(
    () => ({
      template: getCloudTemplate("wedding-classic"),
      photoUrls: picked.map((i) => `/demo-photos/${SAMPLES[i][0]}`),
      guestUrl: window.location.origin,
      fit: "cover" as const,
      filter: "original" as const,
      photoLab: DEFAULT_CLOUD_LAB,
      branding: {
        showCustomText: true,
        title: event.title,
        subtitle: event.subtitle,
        footerText: event.footerText,
        watermarkText: event.watermarkEnabled ? event.studioCredit : "",
        accent: event.themeAccent,
        sample: true,
      },
    }),
    [picked, event]
  );

  useEffect(() => {
    if (!input.photoUrls.length) return setPreview("");
    let gone = false;
    previewCard(input)
      .then((url) => !gone && setPreview(url))
      .catch(() => !gone && setError("เปิดรูปตัวอย่างไม่ได้ ลองโหลดหน้านี้ใหม่"));
    return () => {
      gone = true;
    };
  }, [input]);

  const pick = (i: number) => {
    setMade(null);
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].slice(-3)));
  };

  const make = async () => {
    setBusy(true);
    setError("");
    try {
      const uuid = generateShortUuid();
      const card = await composeStripInBrowser({
        ...input,
        guestUrl: `${window.location.origin}/p/${uuid}?openExternalBrowser=1`,
      });
      const fd = new FormData();
      fd.append("uuid", uuid);
      fd.append("templateId", input.template.id);
      fd.append("sample", "1");
      fd.append("strip", card.stripBlob, `strip_${uuid}.jpg`);
      const d = await api(`/events/${event.id}/strips`, "POST", fd);
      setMade({ image: card.stripDataUrl, link: d.guestUrl });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page first-card">
      <header>
        <span className="brand-mark">
          Phodee<i>.</i>
        </span>
        <button className="txt" onClick={() => onStudio("photos")}>
          ข้ามไป Studio
        </button>
      </header>
      <div>
        <h1>
          ลองทำ<mark>การ์ดใบแรก</mark>
        </h1>
        <p className="mute">เลือกไม่เกิน 3 รูป แล้วกดสร้าง QR รูปตัวอย่างไม่นับใน 50 รูปทดลอง</p>
      </div>
      <div className="first-work">
        <div className="card-seen">{(made?.image || preview) && <img src={made?.image || preview} alt="ตัวอย่างการ์ด" />}</div>
        <div className="samples" role="group" aria-label="รูปตัวอย่าง">
          {SAMPLES.map(([file, alt], i) => {
            const n = picked.indexOf(i);
            return (
              <button key={file} type="button" aria-pressed={n >= 0} aria-label={alt} onClick={() => pick(i)}>
                <img src={`/demo-photos/thumbs/${file}`} alt="" />
                {n >= 0 && <span>{n + 1}</span>}
              </button>
            );
          })}
        </div>
        <div className="first-next">
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          {made ? (
            <>
              <div className="first-made" role="status">
                <QrCode text={made.link} label="QR ของการ์ดใบแรก" />
                <p>
                  <b>การ์ดใบแรกเสร็จแล้ว</b>
                  <span className="small mute">ลองสแกนด้วยมือถือ เพื่อดูสิ่งที่แขกจะเห็น</span>
                  <a className="small" href={made.link} target="_blank" rel="noreferrer">
                    หรือเปิดบนเครื่องนี้
                  </a>
                </p>
              </div>
              <button className="go next" onClick={() => onStudio("photos")}>
                ใช้กับรูปของฉัน
              </button>
            </>
          ) : (
            <button className="go" disabled={busy || !picked.length || !preview} onClick={() => void make()}>
              {busy ? "กำลังสร้าง" : picked.length ? `สร้าง QR จาก ${picked.length} รูปที่เลือก` : "เลือกรูปก่อน"}
            </button>
          )}
          <p className="small mute">ทำต่อได้เมื่อพร้อม</p>
          <div className="nexts">
            <button onClick={() => onStudio("photos")}>ต่อกล้องหรือเพิ่มรูปของคุณ</button>
            <button onClick={() => onStudio("settings")}>ใส่ลิงก์จองคิวของร้าน</button>
            <button onClick={() => setInviting(true)}>เชิญผู้ช่วยหน้างาน</button>
          </div>
        </div>
      </div>
      {inviting && <Invite onClose={() => setInviting(false)} />}
    </main>
  );
}
