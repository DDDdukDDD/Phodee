import { useState } from "react";
import { markWide } from "../lib/wide";
import { api, type Printer, type PrintJob, type Strip, type useLiveList } from "./api";
import { LoadMore } from "./LoadMore";
import { GuestCode, SendRow } from "./QrScreen";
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

/** Cards already handed over, to show the QR again or see who has not opened theirs. */
export function SentPane(props: {
  strips: ReturnType<typeof useLiveList<Strip>>;
  jobs: PrintJob[];
  printer: Printer;
  onJobsChanged: () => Promise<void>;
  onWork: () => void;
  notify: (m: string) => void;
  /** Cards of this event a guest has opened at least once. */
  opened: number;
}) {
  const { strips, printer } = props;
  const [unseen, setUnseen] = useState(false);
  const [openId, setOpenId] = useState("");
  const active = props.jobs.filter((j) => STATUS[j.status]);
  // The list on screen may already know of a guest the event's own count has not heard about.
  const opened = Math.min(strips.total, Math.max(props.opened, strips.items.filter((s) => s.scans).length));
  const shown = unseen ? strips.items.filter((s) => !s.scans) : strips.items;
  const open = strips.items.find((s) => s.id === openId) || shown[0];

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
            ส่งแล้ว{strips.total > 0 && <mark>{strips.total.toLocaleString("th-TH")} ใบ</mark>}
          </h1>
          {strips.total > 0 && (
            <p className="mute">
              เปิดรูปแล้ว {opened.toLocaleString("th-TH")} ใบ ({Math.round((opened / strips.total) * 100)}%) แตะการ์ดเพื่อเปิด QR อีกครั้ง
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
        {strips.total > 0 && (
          <div className="s-chips" role="group" aria-label="เลือกการ์ดที่แสดง">
            <button type="button" aria-pressed={!unseen} onClick={() => setUnseen(false)}>
              ทั้งหมด {strips.total.toLocaleString("th-TH")}
            </button>
            <button type="button" aria-pressed={unseen} onClick={() => setUnseen(true)}>
              ยังไม่เปิด {(strips.total - opened).toLocaleString("th-TH")}
            </button>
          </div>
        )}
        {strips.loaded && strips.total === 0 && (
          <div className="s-none">
            <h2>ยังไม่มีการ์ดที่ส่ง</h2>
            <p className="mute">การ์ดทุกใบที่สร้างแล้วจะอยู่ที่นี่ บันทึก ส่งต่อ หรือเปิด QR ให้สแกนซ้ำได้เสมอ</p>
            <button type="button" className="s-big navy" onClick={props.onWork}>
              ไปทำการ์ด
            </button>
          </div>
        )}
        <div className="s-cards">
          {shown.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.id === open?.id} className={s.id === openId ? "tapped" : undefined} onClick={() => setOpenId(s.id)}>
              <span>
                <img src={s.thumbUrl || s.stripUrl} onLoad={s.thumbUrl ? undefined : markWide} alt="" loading="lazy" decoding="async" />
              </span>
              <b>{s.createdAt ? dayAndClock(s.createdAt) : "การ์ด"}</b>
              <small className={s.scans ? undefined : "wait"}>{s.scans ? "เปิดแล้ว" : "ยังไม่เปิด"}</small>
            </button>
          ))}
        </div>
        {unseen && shown.length === 0 && !strips.next && <p className="mute">เปิดครบทุกใบแล้ว</p>}
        <LoadMore next={strips.next} onMore={strips.loadMore} />
      </section>
      {open && (
        <section className={openId ? "s-again on" : "s-again"} aria-label="เปิด QR อีกครั้ง">
          <h2>การ์ดเวลา {open.createdAt ? dayAndClock(open.createdAt) : ""}</h2>
          <GuestCode sent={open} label="QR สำหรับเปิดรูปนี้อีกครั้ง" />
          <p role="status">{open.scans ? `เปิดแล้ว ${open.scans} ครั้ง` : "ยังไม่มีใครเปิดรูปนี้"}</p>
          <SendRow sent={{ uuid: open.uuid, guestUrl: open.guestUrl, image: open.stripUrl }} />
          <button type="button" className="s-plain s-shut" onClick={() => setOpenId("")}>
            ปิด
          </button>
        </section>
      )}
    </div>
  );
}
