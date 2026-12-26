import { useEffect, useMemo, useState, type FormEvent } from "react";
import { composeStripInBrowser, DEFAULT_CLOUD_LAB, generateShortUuid, previewCard } from "../lib/canvasComposer";
import { parseEventDate } from "../lib/event-date";
import { getCloudTemplate } from "../lib/templates";
import { forgetTried, readTried } from "../lib/tried";
import { keepStyle, ownStyle, savedStyle } from "./cardStyle";
import { api, EVENT_KINDS, type EventKind, type StudioEvent } from "./api";
import { Invite, QrCode } from "./Invite";
import { samplesFor } from "./SampleCard";
import { SendRow } from "./QrScreen";
import { handheld } from "./AddPhotos";
import { Door } from "./SignIn";

/** The one screen between signing in and making a card. */
export function Welcome({ onDone }: { onDone: (event: StudioEvent, studioName: string) => void }) {
  const [f, setF] = useState(() => ({ studioName: "", eventName: "", dateText: "", kind: "wedding" as EventKind, templateId: "", paper: "", ...readTried() }));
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
      forgetTried();
      if (f.paper) keepStyle(d.event, { ...ownStyle(d.event), paper: f.paper });
      onDone(d.event, d.studioName);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Door back={<a className="door-back" href="/">← หน้าแรก</a>}>
      <div>
        <h1>
          ตั้งค่า<mark>ครั้งเดียว</mark> แล้วเริ่มเลย
        </h1>
        <p className="mute">แก้ทีหลังได้ทุกอย่าง โลโก้และสีค่อยใส่ทีหลัง</p>
      </div>
      <form onSubmit={(e) => void start(e)}>
        <label className="field">
          ชื่องานแรก
          <input {...text("eventName", 80)} required autoFocus placeholder="งานแต่ง มิ้นท์ & ต้น" />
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
        <label className="field">
          ชื่อที่แสดงใต้รูป (ไม่บังคับ)
          <input {...text("studioName", 80)} autoComplete="organization" placeholder="ชื่อคุณ หรือชื่อร้าน" />
        </label>
        <p className="tip">
          เริ่มแบบทดลองฟรี 50 รูปต่องาน การ์ดมีคำว่า “ตัวอย่าง” และอัลบั้มเก็บ 3 วัน เปิดงานจริงเมื่อพร้อม
        </p>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        <button className="go next" disabled={busy || !f.eventName.trim()}>
          {busy ? "กำลังสร้าง" : "ทำการ์ดใบแรก"}
        </button>
      </form>
    </Door>
  );
}

/** A real card with a working QR from sample photos. It is kept out of the album, the lists and the 50 photos. */
export function FirstCard({
  event,
  onStudio,
  back,
}: {
  event: StudioEvent;
  onStudio: (to: "home" | "setup" | "settings") => void;
  /** Opened from the Studio, not straight after signing up. */
  back?: boolean;
}) {
  const samples = useMemo(() => samplesFor(event.kind), [event.kind]);
  // A photo with no frame would show nothing of what a card can be.
  const [{ template, paper }] = useState(() => {
    const { templateId, paper } = savedStyle(event);
    const chosen = getCloudTemplate(templateId);
    return { template: chosen.plain ? getCloudTemplate("arch-strip") : chosen, paper };
  });
  const need = template.photosRequired;
  const [picked, setPicked] = useState(() => samples.map((_, i) => i).slice(0, need));
  const [preview, setPreview] = useState("");
  const [made, setMade] = useState<{ uuid: string; image: string; link: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [inviting, setInviting] = useState(false);

  const input = useMemo(
    () => ({
      template,
      paper,
      photoUrls: picked.map((i) => samples[i].url),
      fit: "cover" as const,
      filter: "original" as const,
      photoLab: DEFAULT_CLOUD_LAB,
      branding: {
        title: event.title,
        subtitle: event.subtitle,
        footerText: event.footerText,
        watermarkText: event.watermarkEnabled ? event.studioCredit : "",
        accent: event.themeAccent,
        logoUrl: event.logoCardUrl,
        sample: true,
      },
    }),
    [picked, event, samples, template, paper]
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
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].slice(-need)));
  };

  const make = async () => {
    setBusy(true);
    setError("");
    try {
      const uuid = generateShortUuid();
      const card = await composeStripInBrowser(input);
      const fd = new FormData();
      fd.append("uuid", uuid);
      fd.append("templateId", input.template.id);
      fd.append("sample", "1");
      fd.append("strip", card.stripBlob, `strip_${uuid}.jpg`);
      const d = await api(`/events/${event.id}/strips`, "POST", fd);
      setMade({ uuid, image: card.stripDataUrl, link: d.guestUrl });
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
        <button className="txt" onClick={() => onStudio("home")}>
          {back ? "กลับหน้างาน" : "ข้ามไป Studio"}
        </button>
      </header>
      <div>
        <h1>
          ลองทำ<mark>{back ? "การ์ดตัวอย่าง" : "การ์ดใบแรก"}</mark>
        </h1>
        <p className="mute">{need > 1 ? `เลือกไม่เกิน ${need} รูป` : "เลือก 1 รูป"} แล้วกดสร้างการ์ด รูปตัวอย่างไม่นับใน 50 รูปทดลอง</p>
      </div>
      <div className={template.pair ? "first-work" : "first-work wide"}>
        <div className="card-seen" style={{ aspectRatio: `${template.width} / ${template.height}` }}>{(made?.image || preview) && <img src={made?.image || preview} alt="ตัวอย่างการ์ด" />}</div>
        <div className="samples" role="group" aria-label="รูปตัวอย่าง">
          {samples.map(({ thumb, alt }, i) => {
            const n = picked.indexOf(i);
            return (
              <button key={thumb} type="button" aria-pressed={n >= 0} aria-label={alt} onClick={() => pick(i)}>
                <img src={thumb} alt="" />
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
                {!handheld() && <QrCode text={made.link} label="QR ของการ์ดใบแรก" />}
                <p>
                  <b>{back ? "การ์ดเสร็จแล้ว" : "การ์ดใบแรกเสร็จแล้ว"}</b>
                  <span className="small mute">{handheld() ? "บันทึก ส่งให้เพื่อน หรือดูหน้าที่คนสแกน QR จะเห็น" : "ลองสแกนด้วยมือถือ เพื่อดูหน้าที่คนรับจะเห็น"}</span>
                  <a className="small" href={made.link} target="_blank" rel="noreferrer">
                    เปิดบนเครื่องนี้
                  </a>
                </p>
              </div>
              {handheld() && <SendRow sent={{ uuid: made.uuid, guestUrl: made.link, image: made.image }} />}
              <button className="go next" onClick={() => onStudio("setup")}>
                ใช้กับรูปของฉัน
              </button>
            </>
          ) : (
            <button className="go" disabled={busy || !picked.length || !preview} onClick={() => void make()}>
              {busy ? "กำลังสร้าง" : picked.length ? `สร้างการ์ดจาก ${picked.length} รูปที่เลือก` : "เลือกรูปก่อน"}
            </button>
          )}
          <p className="small mute">ทำต่อได้เมื่อพร้อม</p>
          <div className="nexts">
            <button onClick={() => onStudio("setup")}>ต่อกล้องหรือมือถือ</button>
            <button onClick={() => onStudio("settings")}>ใส่ลิงก์จองคิวของร้าน</button>
            <button onClick={() => setInviting(true)}>เชิญผู้ช่วยหน้างาน</button>
          </div>
        </div>
      </div>
      {inviting && <Invite onClose={() => setInviting(false)} />}
    </main>
  );
}
