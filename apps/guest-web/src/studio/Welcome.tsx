import { useEffect, useMemo, useState } from "react";
import { composeStripInBrowser, DEFAULT_CLOUD_LAB, generateShortUuid, previewCard } from "../lib/canvasComposer";
import { getCloudTemplate } from "../lib/templates";
import { forgetTried, readTried } from "../lib/tried";
import { keepStyle, ownStyle, savedStyle } from "./cardStyle";
import { api, ApiError, type StudioEvent } from "./api";
import { QrCode } from "./Invite";
import { samplesFor } from "./SampleCard";
import { SendRow } from "./QrScreen";
import { handheld } from "./AddPhotos";
import { Door } from "./SignIn";

let making: Promise<string> | null = null;
/** Makes the first event, from what was tried on the home page if anything was. Asked once, however often the screen is drawn. */
function firstEvent(): Promise<string> {
  making ??= (async () => {
    try {
      const tried = readTried();
      const d = await api("/setup", "POST", tried || {});
      if (tried?.paper) keepStyle(d.event, { ...ownStyle(d.event), paper: tried.paper });
      forgetTried();
      return d.studioName as string;
    } catch (err) {
      // Another tab was quicker.
      if (err instanceof ApiError && err.code === "SETUP_DONE") return "";
      throw err;
    } finally {
      making = null;
    }
  })();
  return making;
}

/** Nothing to fill in after signing in: the first event is made, and the Studio opens on it. */
export function Begin({ onDone }: { onDone: (studioName: string) => void }) {
  const [error, setError] = useState("");
  const go = () => {
    setError("");
    firstEvent().then(onDone, (err) => setError((err as Error).message));
  };
  useEffect(go, []);
  return (
    <Door>
      <h1>{error ? "เปิด Studio ไม่สำเร็จ" : "กำลังเปิด Studio"}</h1>
      {error && (
        <>
          <p className="alert" role="alert">
            {error}
          </p>
          <button className="go next" onClick={go}>
            ลองอีกครั้ง
          </button>
        </>
      )}
    </Door>
  );
}

/** A real card with a working QR from sample photos. It is kept out of the album, the lists and the free photos. */
export function FirstCard({
  event,
  onStudio,
}: {
  event: StudioEvent;
  onStudio: (to: "home" | "setup") => void;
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
          กลับหน้างาน
        </button>
      </header>
      <div>
        <h1>
          ลองทำ<mark>การ์ดตัวอย่าง</mark>
        </h1>
        <p className="mute">{need > 1 ? `เลือกไม่เกิน ${need} รูป` : "เลือก 1 รูป"} แล้วกดสร้างการ์ด รูปตัวอย่างไม่นับในรูปฟรีของคุณ</p>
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
                {!handheld() && <QrCode text={made.link} label="QR ของการ์ดตัวอย่าง" />}
                <p>
                  <b>การ์ดเสร็จแล้ว</b>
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
        </div>
      </div>
    </main>
  );
}
