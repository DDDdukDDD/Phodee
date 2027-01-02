import { useEffect, useRef, useState } from "react";
import type { Duty, Photo, StudioEvent } from "../api";
import type { Uploads } from "../useUpload";
import type { CameraFolder } from "../CameraFolder";
import { Qr } from "./parts";
import { num } from "./words";
import type { Work } from "./work";

export const albumLink = (id: string) => `${window.location.origin}/album/${id}`;
/** LINE's own browser cannot save pictures well, so the QR asks for the phone's. */
export const albumScan = (id: string) => `${albumLink(id)}?openExternalBrowser=1`;

/** The guests' QR, beside the photos. */
export function QrSide({ event, line, onHide, onFull, onSign }: { event: StudioEvent; line: string; onHide?: () => void; onFull: () => void; onSign?: () => void }) {
  return (
    <aside className="sd">
      <div className="box qb">
        {onHide && <button type="button" className="qx" aria-label="ย่อกล่อง QR" onClick={onHide}>✕</button>}
        <div>
          <h2>แขกสแกนรับรูป</h2>
          <p className="mute">{line}</p>
        </div>
        <Qr text={albumScan(event.id)} label="QR ของอัลบั้ม" />
        <div className="two keep">
          {onSign ? <button type="button" className="pill" onClick={onSign}>ป้ายตั้งโต๊ะ</button> : <button type="button" className="pill" onClick={onFull}>เต็มจอ</button>}
          {/* A new tab, so a connected camera is not let go. */}
          <a className="pill" href={albumLink(event.id)} target="_blank" rel="noreferrer">แบบที่แขกเห็น</a>
        </div>
      </div>
    </aside>
  );
}

/** The QR alone, large, to turn the screen towards the guests. */
export function FullQr({ event, onClose }: { event: StudioEvent; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="fq" aria-label="QR เต็มจอ" onClose={onClose}>
      <h1>{event.name}</h1>
      <Qr text={albumScan(event.id)} label="QR ของอัลบั้ม" />
      <p>เปิดกล้องมือถือ แล้วส่องที่ QR</p>
      <button type="button" className="pill" onClick={() => ref.current?.close()}>ปิด</button>
    </dialog>
  );
}

/** Whose photos. Nothing is shown while one person takes them all. */
export function PeopleTabs({ work, duty, mine, by, onBy, counts }: { work: Work | null; duty: Duty; mine: string; by: string | null; onBy: (id: string | null) => void; counts?: boolean }) {
  if (!work) return null;
  const of = (id: string) => work.counts.filter((c) => c.duty === duty && c.person === id).reduce((n, c) => n + c.n, 0);
  const people = [{ id: "", name: mine }, ...work.people.filter((p) => p.duty === duty)].filter((p) => of(p.id));
  if (people.length < 2) return null;
  return (
    <div className="pp" role="group" aria-label="ดูรูปของใคร">
      {[{ id: null as string | null, name: "ทุกคน" }, ...people].map((p) => (
        <button key={p.id ?? "all"} type="button" aria-pressed={by === p.id} onClick={() => onBy(p.id)}>
          {p.name}
          {counts && <> <span>{num(p.id === null ? people.reduce((n, x) => n + of(x.id), 0) : of(p.id))}</span></>}
        </button>
      ))}
    </div>
  );
}
export const nameOf = (work: Work | null, id: string | undefined, mine: string) => (id ? work?.people.find((p) => p.id === id)?.name || "ช่าง" : mine);

/** Whether everything taken has reached the system. */
export function Net({ camera, uploads, offline }: { camera: CameraFolder; uploads: Uploads; offline: boolean }) {
  if (camera.trouble) return <span className="dot off" role="status">{camera.trouble}</span>;
  if (offline || uploads.q.state === "offline") return <span className="dot off" role="status">เน็ตหลุด ถ่ายต่อได้ กลับมาแล้วส่งให้เอง</span>;
  if (uploads.progress) return <span className="dot idle" role="status">กำลังส่ง {num(uploads.progress.done)}/{num(uploads.progress.total)}</span>;
  return camera.on ? <span className="dot" role="status">พร้อมรับรูป</span> : null;
}

/** Sending photos chosen on this device: how far, how long, and what to do about the ones that failed. */
export function SendBar({ uploads, idle, onShow }: { uploads: Uploads; idle?: string; onShow?: () => void }) {
  const { q, queue } = uploads;
  if (q.state === "idle") return idle ? <p className="mute">{idle}</p> : null;
  if (q.state === "done") {
    return (
      <>
        <div className="ux" role="status">
          <b className={q.bad ? undefined : "ok"}>{q.bad ? `ส่งแล้ว ${num(q.sent)} รูป` : `✓ ส่งครบ ${num(q.sent)} รูป`}</b>
          {q.bad > 0 && (
            <span className="bad">
              {num(q.bad)} รูปส่งไม่ได้: {uploads.failed.slice(0, 2).map((f) => f.name).join(", ")}
              {q.bad > 2 && " และอื่นๆ"}
            </span>
          )}
        </div>
        <div className="ua">
          {q.bad > 0 ? <button type="button" className="pill" onClick={() => queue.retryBad()}>ลองใหม่</button> : onShow && <button type="button" className="pill" onClick={onShow}>ดูรูปที่เพิ่งส่ง</button>}
          <button type="button" className="lnk" onClick={() => queue.clear()}>ปิด</button>
        </div>
      </>
    );
  }
  const pct = Math.floor((q.sent / Math.max(1, q.total)) * 100);
  const stopped = q.state === "stopped" || q.state === "full";
  const say =
    q.state === "offline"
      ? "เน็ตหลุด หยุดรอไว้ เน็ตกลับมาแล้วส่งต่อเอง"
      : q.state === "full"
        ? "งานนี้รับรูปครบจำนวนแล้ว รูปที่ส่งแล้วยังอยู่ครบ"
        : stopped
          ? "หยุดไว้ รูปที่ส่งแล้วยังอยู่ครบ"
          : `${q.left === null ? "" : q.left < 60 ? "เหลือไม่ถึง 1 นาที · " : `เหลือประมาณ ${Math.ceil(q.left / 60)} นาที · `}อย่าเพิ่งปิดหน้านี้`;
  return (
    <>
      <div className="ux">
        <p>
          <b>ส่งแล้ว {num(q.sent)} จาก {num(q.total)} รูป</b>
          <b>{pct}%</b>
        </p>
        <div className={`pb ${stopped ? "stop" : q.state === "offline" ? "off" : ""}`} role="progressbar" aria-label="ความคืบหน้าการส่งรูป" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <p className="mute sm" role="status">{say}</p>
      </div>
      <div className="ua">
        {stopped ? (
          <>
            <button type="button" className="pill" onClick={() => queue.carryOn()}>ส่งต่อ</button>
            <button type="button" className="lnk" onClick={() => queue.clear()}>ไม่ส่งแล้ว</button>
          </>
        ) : (
          <button type="button" className="pill" onClick={() => queue.stop()}>หยุด</button>
        )}
      </div>
    </>
  );
}

/** Says when new photos came in above what is being looked at. */
export function useFresh(items: Photo[], key: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [fresh, setFresh] = useState(0);
  const first = useRef({ key: "", id: "" });
  const top = items[0]?.id || "";
  const scroller = () => {
    const el = ref.current;
    return el && el.scrollHeight > el.clientHeight + 4 && getComputedStyle(el).overflowY !== "visible" ? el : document.scrollingElement!;
  };
  useEffect(() => {
    const was = first.current;
    first.current = { key, id: top };
    if (was.key !== key || !was.id || !top || was.id === top) return void (was.key !== key && setFresh(0));
    const at = items.findIndex((x) => x.id === was.id);
    if (at > 0 && scroller().scrollTop > 300) setFresh((n) => n + at);
  }, [top, key]);
  return {
    ref,
    fresh,
    toTop: () => {
      setFresh(0);
      scroller().scrollTo({ top: 0, behavior: "smooth" });
    },
  };
}

/** One photo, large, with the next one a key away. */
export function Viewer(props: { items: Photo[]; id: string; onId: (id: string) => void; onClose: () => void; by: (p: Photo) => string; total: number; children: (p: Photo) => React.ReactNode; hid?: (p: Photo) => boolean }) {
  const { items, id } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const at = items.findIndex((x) => x.id === id);
  const p = items[at];
  useEffect(() => {
    if (p && !ref.current?.open) ref.current?.showModal();
    if (!p) props.onClose();
  }, [p]);
  if (!p) return null;
  const step = (n: number) => props.onId(items[(at + n + items.length) % items.length].id);
  const hid = props.hid?.(p);
  return (
    <dialog
      ref={ref}
      aria-label="ดูรูป"
      onClose={props.onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
    >
      <div className="gvw">
        <div className={hid ? "big hid" : "big"}>
          <img key={p.id} src={p.url} style={{ backgroundImage: `url("${p.thumbUrl}")` }} alt="รูปที่เลือกดู" />
          {hid && <span className="tag">ซ่อนจากแขก</span>}
        </div>
        <div className="row rvr">
          <button type="button" className="pill" aria-label="รูปก่อนหน้า" onClick={() => step(-1)}>←</button>
          <button type="button" className="pill" aria-label="รูปถัดไป" onClick={() => step(1)}>→</button>
          <span className="nn">{num(at + 1)} จาก {num(props.total)}</span>
          <span className="mute">{props.by(p)}</span>
          <span style={{ flex: 1 }} />
          {props.children(p)}
          <button type="button" className="pill" onClick={() => ref.current?.close()}>ปิด</button>
        </div>
      </div>
    </dialog>
  );
}
