import { useState } from "react";
import { markWide } from "../lib/wide";
import { api, type Printer, type PrintJob, type Strip, type useLiveList } from "./api";
import { Dialog } from "./Dialog";
import { LoadMore } from "./LoadMore";
import { GuestCode, phone, SendRow } from "./QrScreen";
import { dayAndClock } from "./when";

const STATUS: Record<string, string> = {
  queued: "รอพิมพ์",
  printing: "กำลังพิมพ์",
  failed: "พิมพ์ไม่สำเร็จ",
  check: "ขาดการติดต่อระหว่างพิมพ์ ดูที่เครื่องพิมพ์ก่อนสั่งซ้ำ",
};
const needsPerson = (j: PrintJob) => j.status === "failed" || j.status === "check";

export function printerText(p: Printer): string {
  if (!p.state) return "ยังไม่ได้ต่อเครื่องพิมพ์";
  if (!p.online) return "โน้ตบุ๊กที่ต่อเครื่องพิมพ์ออฟไลน์";
  if (p.state.printerMode !== "hardware") return "โน้ตบุ๊กออนไลน์ แต่ยังไม่ได้เลือกเครื่องพิมพ์จริง";
  return `${p.state.printerName} พร้อมพิมพ์ เหลือ ${p.state.paperRemaining} แผ่น`;
}

/** A photo shared as taken has the photo's own id behind this. It is taken out of the album, not deleted. */
const photoOf = (s: Strip) => (s.id.startsWith("str-ph-") ? s.id.slice(4) : "");

/** Every card made in the event: to keep, send, show the QR again, or delete. */
export function SentPane(props: {
  strips: ReturnType<typeof useLiveList<Strip>>;
  jobs: PrintJob[];
  printer: Printer;
  onJobsChanged: () => Promise<void>;
  onWork: () => void;
  /** Deleting is the owner's; helpers may only take a photo out of the album. */
  owner: boolean;
  /** A card or photo is gone from the list. */
  onRemoved: () => Promise<unknown>;
  notify: (m: string) => void;
  /** Cards of this event a guest has opened at least once. */
  opened: number;
}) {
  const { strips, printer } = props;
  const [unseen, setUnseen] = useState(false);
  const [openId, setOpenId] = useState("");
  const [small] = useState(phone);
  const [code, setCode] = useState(false);
  const [removing, setRemoving] = useState<Strip | null>(null);
  const [busy, setBusy] = useState(false);
  const active = props.jobs.filter((j) => STATUS[j.status]);
  // The list on screen may already know of a guest the event's own count has not heard about.
  const opened = Math.min(strips.total, Math.max(props.opened, strips.items.filter((s) => s.scans).length));
  const shown = unseen ? strips.items.filter((s) => !s.scans) : strips.items;
  const open = strips.items.find((s) => s.id === openId) || shown[0];

  const pick = (id: string) => {
    setOpenId(id);
    setCode(false);
  };
  const remove = async (s: Strip) => {
    setBusy(true);
    const photo = photoOf(s);
    try {
      await (photo ? api(`/photos/${photo}/share`, "POST", { on: false }) : api(`/strips/${s.id}`, "DELETE"));
      setRemoving(null);
      pick("");
      props.notify(photo ? "ซ่อนแล้ว รูปจะหายจากอัลบั้มภายในราวหนึ่งนาที" : "ลบการ์ดแล้ว");
      await props.onRemoved();
    } catch (err) {
      props.notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (id: string, action: "retry" | "cancel") => {
    try {
      await api(`/print-queue/${id}/${action}`, "POST");
    } catch (err) {
      props.notify((err as Error).message);
    }
    await props.onJobsChanged();
  };

  return (
    <div className="s-sent">
      <section className="s-sent-list">
        <div>
          <h1>
            การ์ดของฉัน{strips.total > 0 && <mark>{strips.total.toLocaleString("th-TH")} ใบ</mark>}
          </h1>
          {strips.total > 0 && (
            <p className="mute">
              แตะการ์ดเพื่อบันทึก ส่งต่อ หรือเปิด QR
              {opened > 0 && ` · มีคนเปิดดูแล้ว ${opened.toLocaleString("th-TH")} ใบ`}
            </p>
          )}
        </div>
        {(printer.state || active.length > 0) && (
          <section className="s-print">
            <p>
              <b>คิวพิมพ์</b> <span className={printer.online ? "mute" : "bad"}>{printerText(printer)}</span>
            </p>
            {active.length > 0 && (
              <ul className="list">
                {active.map((j) => (
                  <li key={j.id}>
                    <div>
                      {j.event_name} · {j.copies} แผ่น
                      <div className={needsPerson(j) ? "bad small" : "mute small"}>
                        {STATUS[j.status]}
                        {j.status === "failed" && j.error_msg ? `: ${j.error_msg}` : ""}
                      </div>
                    </div>
                    <div className="links">
                      {needsPerson(j) && (
                        <button type="button" className="txt" onClick={() => void act(j.id, "retry")}>
                          พิมพ์อีกครั้ง
                        </button>
                      )}
                      {j.status !== "printing" && (
                        <button type="button" className="txt" onClick={() => void act(j.id, "cancel")}>
                          เอาออก
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {/* Only of use once cards are being opened by others. */}
        {opened > 0 && (
          <div className="s-chips" role="group" aria-label="เลือกการ์ดที่แสดง">
            <button type="button" aria-pressed={!unseen} onClick={() => setUnseen(false)}>
              ทั้งหมด {strips.total.toLocaleString("th-TH")}
            </button>
            <button type="button" aria-pressed={unseen} onClick={() => setUnseen(true)}>
              ยังไม่มีคนเปิด {(strips.total - opened).toLocaleString("th-TH")}
            </button>
          </div>
        )}
        {strips.loaded && strips.total === 0 && (
          <div className="s-none">
            <h2>ยังไม่มีการ์ด</h2>
            <p className="mute">การ์ดทุกใบที่สร้างแล้วจะอยู่ที่นี่ บันทึก ส่งต่อ หรือเปิด QR ให้สแกนซ้ำได้เสมอ</p>
            <button type="button" className="s-big navy" onClick={props.onWork}>
              ไปทำการ์ด
            </button>
          </div>
        )}
        <div className="s-cards">
          {shown.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.id === open?.id} className={s.id === openId ? "tapped" : undefined} onClick={() => pick(s.id)}>
              <span>
                <img src={s.thumbUrl || s.stripUrl} onLoad={s.thumbUrl ? undefined : markWide} alt="" loading="lazy" decoding="async" />
              </span>
              <b>{s.createdAt ? dayAndClock(s.createdAt) : "การ์ด"}</b>
              {opened > 0 && <small className={s.scans ? undefined : "wait"}>{s.scans ? "เปิดแล้ว" : "ยังไม่มีคนเปิด"}</small>}
            </button>
          ))}
        </div>
        {unseen && shown.length === 0 && !strips.next && <p className="mute">เปิดครบทุกใบแล้ว</p>}
        <LoadMore next={strips.next} onMore={strips.loadMore} />
      </section>
      {open && (
        <section className={openId ? "s-again on" : "s-again"} aria-label="การ์ดที่เลือก">
          {/* What was made comes first and largest; the code beside it is only a way to pass it on. */}
          {!(small && code) && <img className="s-mine-card" src={open.stripUrl} alt="การ์ดที่เลือก" />}
          <div className="s-beside">
            <h2>การ์ดเวลา {open.createdAt ? dayAndClock(open.createdAt) : ""}</h2>
            {/* A phone cannot scan its own screen, so there the code waits to be asked for. */}
            {(!small || code) && <GuestCode sent={open} label="QR สำหรับเปิดรูปนี้อีกครั้ง" />}
            {open.scans ? <p role="status">เปิดแล้ว {open.scans} ครั้ง</p> : null}
            <SendRow main={small && !code} sent={{ uuid: open.uuid, guestUrl: open.guestUrl, image: open.stripUrl }} />
            <div className="s-acts s-mid">
              {small && (
                <button type="button" className="s-pill" onClick={() => setCode(!code)}>
                  {code ? "กลับไปดูการ์ด" : "ให้คนอื่นสแกน QR"}
                </button>
              )}
              {(photoOf(open) || props.owner) && (
                <button type="button" className="s-pill" onClick={() => setRemoving(open)}>
                  {photoOf(open) ? "ซ่อนจากอัลบั้ม" : "ลบการ์ด"}
                </button>
              )}
            </div>
            <button type="button" className="s-plain s-shut" onClick={() => pick("")}>
              ปิด
            </button>
          </div>
        </section>
      )}
      {removing && (
        <Dialog title={photoOf(removing) ? "ซ่อนรูปนี้จากอัลบั้ม" : "ลบการ์ดใบนี้"} onClose={() => setRemoving(null)}>
          <div className="stack">
            <img className="s-gone" src={removing.thumbUrl || removing.stripUrl} alt="" />
            <p>
              {photoOf(removing)
                ? "คนที่มี QR หรือลิงก์จะไม่เห็นรูปนี้ ให้กลับมาเห็นอีกได้จากหน้า “ทำการ์ด”"
                : "การ์ดจะหายจากอัลบั้ม และ QR กับลิงก์ของใบนี้จะเปิดไม่ได้ กู้คืนไม่ได้ รูปต้นฉบับยังอยู่"}
            </p>
            <button type="button" className="go" disabled={busy} onClick={() => void remove(removing)}>
              {photoOf(removing) ? "ซ่อน" : busy ? "กำลังลบ" : "ลบถาวร"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
