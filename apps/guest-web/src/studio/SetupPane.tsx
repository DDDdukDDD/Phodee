import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AddPhotos, handheld } from "./AddPhotos";
import { api, type Photo, type StudioEvent } from "./api";
import { canWatch, type CameraFolder } from "./CameraFolder";
import { Icon } from "./Icon";
import { QrCode } from "./Invite";
import type { Uploads } from "./useUpload";

const Chain = ({ parts }: { parts: Array<["camera" | "folder" | "phone" | "image", string]> }) => (
  <div className="s-chain" aria-hidden="true">
    {parts.map(([icon, label]) => (
      <span key={label}>
        <i>
          <Icon name={icon} />
        </i>
        {label}
      </span>
    ))}
  </div>
);

/** Shown to one phone, once. It signs that phone in, so it must not be left where guests can scan it. */
function PhoneLink({ eventId, onBack }: { eventId: string; onBack: () => void }) {
  const [link, setLink] = useState<{ code: string; until: number } | null>(null);
  const [state, setState] = useState<"wait" | "used" | "over">("wait");
  const [error, setError] = useState("");

  const make = useCallback(async () => {
    setError("");
    setLink(null);
    setState("wait");
    try {
      const d = await api("/phone-link", "POST", { eventId });
      setLink({ code: d.code, until: Date.now() + d.seconds * 1000 });
    } catch (err) {
      setError((err as Error).message);
    }
  }, [eventId]);
  useEffect(() => void make(), [make]);

  useEffect(() => {
    if (!link || state !== "wait") return;
    const t = window.setInterval(async () => {
      try {
        const d = await api("/phone-link/check", "POST", { code: link.code });
        if (d.used) setState("used");
        else if (!d.open) setState("over");
      } catch {
        // Offline for a moment: the QR still ends on time.
        if (Date.now() > link.until) setState("over");
      }
    }, 2500);
    return () => window.clearInterval(t);
  }, [link, state]);

  const address = link ? `${window.location.origin}/phone#${link.code}` : "";
  return (
    <main className="s-stage">
      {state === "used" ? (
        <>
          <p className="s-tick">✓ มือถือต่อแล้ว</p>
          <h1>ถ่ายหนึ่งรูปด้วยมือถือ</h1>
          <p role="status">กำลังรอรูปแรก หน้านี้จะเปลี่ยนให้เอง</p>
        </>
      ) : (
        <>
          <h1>สแกนด้วยมือถือที่จะใช้ถ่าย</h1>
          {state === "over" || error ? (
            <>
              <p role="alert">{error || "QR หมดอายุแล้ว"}</p>
              <button type="button" className="s-big" onClick={() => void make()}>
                แสดง QR ใหม่
              </button>
            </>
          ) : (
            <div className="s-code">{address && <QrCode text={address} label="QR สำหรับต่อมือถือเครื่องนี้" />}</div>
          )}
          <p>
            ใช้ได้เครื่องเดียว และหมดอายุใน 5 นาที
            <br />
            อย่าให้แขกสแกน QR นี้
          </p>
          {import.meta.env.DEV && address && (
            <a href={address} target="_blank" rel="noreferrer">
              เครื่องทดสอบ: เปิดลิงก์ของมือถือ
            </a>
          )}
        </>
      )}
      <button type="button" className="s-plain" onClick={onBack}>
        ย้อนกลับ
      </button>
    </main>
  );
}

/** From nothing to the first photo: choose the folder the camera already saves to, or scan with a phone. */
export function SetupPane(props: {
  event: StudioEvent;
  camera: CameraFolder;
  uploads: Uploads;
  /** Newest photo of the event, and how many there are. */
  newest?: Photo;
  total: number;
  onWork: () => void;
  onGuide: () => void;
}) {
  const { camera, uploads, newest, total } = props;
  const [byPhone, setByPhone] = useState(false);
  const [hand] = useState(handheld);
  // How many photos and uploads there were when this screen opened, to notice the first new one.
  const [start, setStart] = useState({ total, added: uploads.added });

  const arrived = (more?: ReactNode) => (
    <main className="s-stage">
      {newest && <img className="s-first" src={newest.thumbUrl} alt="รูปล่าสุดที่เข้าระบบ" />}
      <div>
        <h1>รูปแรกมาแล้ว</h1>
        <p role="status">{camera.on ? "ต่อเสร็จแล้ว ถ่ายต่อได้เลย รูปจะขึ้นเองทุกรูป" : "ถ่ายหรือเพิ่มรูปต่อได้เลย"}</p>
      </div>
      <button type="button" className="s-big" onClick={props.onWork}>
        เริ่มทำการ์ด
      </button>
      {more}
    </main>
  );

  if (byPhone && total <= start.total) return <PhoneLink eventId={props.event.id} onBack={() => setByPhone(false)} />;
  if (byPhone) return arrived();

  if (hand) {
    if (uploads.added > start.added) return arrived();
    return (
      <main className="s-setup">
        <div>
          <h1>
            ถ่ายด้วย<mark>เครื่องนี้</mark>
          </h1>
          <p className="mute">ถ่ายแล้วรูปเข้างานทันที ไม่ต้องตั้งค่าอะไร</p>
        </div>
        <Chain parts={[["phone", "เครื่องนี้"], ["image", "Phodee"]]} />
        <div className="s-stack">
          <AddPhotos uploads={uploads} camera className="s-big">
            {uploads.progress ? "กำลังส่งรูป" : "ถ่ายรูปแรก"}
          </AddPhotos>
          <AddPhotos uploads={uploads} className="s-line">
            เลือกรูปที่มีอยู่
          </AddPhotos>
          {uploads.failed.length > 0 && (
            <p className="bad" role="alert">
              ส่งไม่สำเร็จ {uploads.failed.length} รูป{" "}
              <button type="button" className="txt" onClick={() => void uploads.upload(uploads.failed)}>
                ลองใหม่
              </button>
            </p>
          )}
        </div>
        <section className="s-aside">
          <Icon name="camera" />
          <p>
            <b>ใช้กล้องที่ต่อกับคอม</b>
            <br />
            เปิด {window.location.host}/studio บนคอมเครื่องนั้น แล้วเลือกโฟลเดอร์รูป รูปจะขึ้นที่เครื่องนี้ด้วย
          </p>
        </section>
      </main>
    );
  }

  if (camera.opening) {
    return (
      <main className="s-stage">
        <h1>กำลังเปิดโฟลเดอร์ {camera.opening}</h1>
        <p role="status">โฟลเดอร์ที่มีรูปมากจะใช้เวลาสักครู่</p>
      </main>
    );
  }

  if (camera.on) {
    const others = (
      <div className="s-acts">
        <button type="button" className="s-pill" onClick={() => void camera.pick()}>
          เลือกโฟลเดอร์ใหม่
        </button>
        <button type="button" className="s-pill" onClick={camera.stop}>
          เลิกต่อกล้อง
        </button>
      </div>
    );
    if (camera.sent > 0) return arrived(others);
    return (
      <main className="s-stage">
        <p className="s-tick">✓ ต่อกับโฟลเดอร์ {camera.on.name} แล้ว</p>
        <h1>ถ่ายหนึ่งรูป</h1>
        <p role="status">กำลังรอรูปจากกล้อง ใช้เฉพาะรูปที่ถ่ายตั้งแต่ตอนนี้ อย่าปิดหน้านี้</p>
        {camera.trouble && (
          <p className="s-warn" role="alert">
            {camera.trouble}
          </p>
        )}
        {camera.older > 0 && (
          <button type="button" className="s-pill" onClick={camera.takeOlder}>
            เอารูปเดิมในโฟลเดอร์ด้วย {camera.older.toLocaleString("th-TH")} รูป
          </button>
        )}
        {others}
        {total > 0 && (
          <button type="button" className="s-plain" onClick={props.onWork}>
            ไปทำการ์ดเลย
          </button>
        )}
      </main>
    );
  }

  // A phone needs nothing set up, so it comes first, unless this computer has had a camera before.
  const known = Boolean(camera.before);
  const byCamera = (
    <section key="camera" className={known ? "first-way" : undefined}>
      <Chain parts={[["camera", "กล้อง"], ["folder", "โฟลเดอร์รูป"], ["image", "Phodee"]]} />
      <div>
        <h2>กล้องที่ต่อกับคอม</h2>
        <p className="mute">
          {canWatch ? "เลือกโฟลเดอร์ที่โปรแกรมของกล้องเก็บรูปอยู่แล้ว" : "เปิดหน้านี้ใน Chrome หรือ Edge บนคอมก่อน เบราว์เซอร์นี้รับรูปจากกล้องเองไม่ได้"}
        </p>
      </div>
      {camera.trouble && (
        <p className="bad" role="alert">
          {camera.trouble}
        </p>
      )}
      <div className="s-stack">
        {!canWatch ? (
          <AddPhotos uploads={uploads} className="s-line">
            เลือกรูปจากเครื่องนี้แทน
          </AddPhotos>
        ) : camera.before ? (
          <>
            <button type="button" className="s-big" onClick={() => void camera.resume()}>
              ต่อโฟลเดอร์เดิม “{camera.before}”
            </button>
            <button type="button" className="s-line" onClick={() => void camera.pick()}>
              เลือกโฟลเดอร์อื่น
            </button>
          </>
        ) : (
          <button type="button" className="s-line" onClick={() => void camera.pick()}>
            เลือกโฟลเดอร์รูป
          </button>
        )}
        {canWatch && <p className="mute small">ถ้าเบราว์เซอร์ถาม กดอนุญาต ครั้งหน้าต่อให้เอง หรือกดแค่ครั้งเดียว</p>}
      </div>
    </section>
  );
  const byScan = (
    <section key="phone" className={known ? undefined : "first-way"}>
      <Chain parts={[["phone", "มือถือ"], ["image", "Phodee"]]} />
      <div>
        <h2>มือถือหรือ iPad</h2>
        <p className="mute">{known ? "" : "ง่ายที่สุด "}สแกน QR ด้วยมือถือ แล้วถ่ายจากเครื่องนั้นได้เลย</p>
      </div>
      <div className="s-stack">
        <button
          type="button"
          className={known ? "s-line" : "s-big"}
          onClick={() => {
            setStart({ total, added: uploads.added });
            setByPhone(true);
          }}
        >
          แสดง QR
        </button>
        <p className="mute small">ไม่ต้องลงแอป และไม่ต้องใส่รหัส</p>
      </div>
    </section>
  );
  return (
    <main className="s-setup wide">
      <div className="s-mid">
        <h1>
          วันนี้ถ่ายด้วย<mark>อะไร</mark>
        </h1>
        <p className="mute">ต่อครั้งเดียว จากนั้นถ่ายแล้วรูปขึ้นเอง</p>
      </div>
      <div className="s-ways">
        {known ? [byCamera, byScan] : [byScan, byCamera]}
      </div>
      <details className="s-help">
        <summary>ไม่รู้ว่ากล้องเก็บรูปไว้โฟลเดอร์ไหน</summary>
        <ol>
          <li>เสียบสายกล้องเข้าคอม แล้วเปิดโปรแกรมของกล้อง เช่น EOS Utility หรือ Imaging Edge</li>
          <li>ถ่ายหนึ่งรูป แล้วดูในโปรแกรมว่ารูปไปอยู่โฟลเดอร์ไหน</li>
          <li>เลือกโฟลเดอร์นั้น ไม่ต้องสร้างใหม่ และไม่ต้องย้ายรูป</li>
          <li>ถ้าเบราว์เซอร์ไม่ยอมให้เลือก ให้เลือกโฟลเดอร์ที่อยู่ข้างในแทน</li>
        </ol>
        <button type="button" className="txt" onClick={props.onGuide}>
          ดูวิธีของกล้องแต่ละยี่ห้อ
        </button>
      </details>
    </main>
  );
}
