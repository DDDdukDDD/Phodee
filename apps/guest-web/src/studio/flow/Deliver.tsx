import { Cover, COVER } from "../../Cover";
import { useState } from "react";
import { thaiDate } from "../../lib/guest";
import { api, isFree, type StudioEvent } from "../api";
import { copyText, lineShare, Sheet } from "./parts";
import { albumLink } from "./Side";
import { count, isLegacy, type Work } from "./work";
import { daysFor } from "../../lib/prices";
import { standIn } from "../../lib/covers";
import { dutiesOf, num } from "./words";


/** After the event: what is left before the customer gets one link with everything. */
export function Deliver(props: { event: StudioEvent; work: Work | null; studioName: string; go: (page: string) => void; onPlans: () => void; onChanged: () => Promise<void>; notify: (m: string) => void }) {
  const { event, work, notify } = props;
  const links = event.links || { full: "", video: "" };
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState(links);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const waiting = count(work, { duty: "roam", state: "wait" });
  // What the customer really sees: photos still waiting to be chosen are not in the album.
  const total = isLegacy(event) ? event.photoCount || 0 : count(props.work, { state: "out" }) + (event.stripCount || 0);
  const roam = dutiesOf(event).includes("roam");
  const out = count(work, { duty: "roam", state: "out" });
  const chosen = !waiting && out > 0;
  /** An album with nothing in it is not work handed over. */
  const ready = total > 0 || Boolean(links.full || links.video);
  const url = albumLink(event.id);
  const message = [`รูปงาน ${event.name}`, `ดูและโหลดรูป: ${url}?openExternalBrowser=1`, links.full && `ไฟล์เต็ม: ${links.full}`, links.video && `วิดีโอ: ${links.video}`, event.expiresAt && `อัลบั้มเก็บถึง ${thaiDate(event.expiresAt)}`].filter(Boolean).join("\n");
  const patch = async (body: object, said: string) => {
    setBusy(true);
    try {
      await api(`/events/${event.id}`, "PATCH", body);
      await props.onChanged();
      notify(said);
      return true;
    } catch (err) {
      setError((err as Error).message);
      notify((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const saveLinks = async () => {
    const bad = [f.full, f.video].some((x) => x.trim() && !/^https:\/\/\S+$/i.test(x.trim()));
    if (bad) return setError("ลิงก์ต้องขึ้นต้นด้วย https://");
    if (await patch({ links: { full: f.full.trim(), video: f.video.trim() } }, "บันทึกลิงก์แล้ว")) setEditing(false);
  };
  const mark = () => void api(`/events/${event.id}/delivered`, "POST", { on: true }).then(props.onChanged, () => {});
  const days = event.retentionDays;
  return (
    <main className="dv">
      <section>
        <h1>ส่งงานให้ลูกค้า</h1>
        <ol className="todo">
          {roam && (
            <li className={chosen ? "dn1" : ""}>
              <i aria-hidden="true">{chosen ? "✓" : ""}</i>
              <div>
                <h3>คัดรูปบรรยากาศ</h3>
                <p className="mute sm">{waiting ? `รอคัด ${num(waiting)} รูป ลูกค้าจะยังไม่เห็น` : out ? `ปล่อยแล้ว ${num(out)} รูป` : "ยังไม่มีรูปที่ปล่อย"}</p>
              </div>
              <button type="button" className="pill" onClick={() => props.go("roam")}>{waiting ? "ไปคัด" : out ? "ดูรูป" : "เปิด"}</button>
            </li>
          )}
          <li className={links.full || links.video ? "dn1" : ""}>
            <i aria-hidden="true">{links.full || links.video ? "✓" : ""}</i>
            <div>
              <h3>ไฟล์เต็มและวิดีโอ <span className="mute">ไม่บังคับ</span></h3>
              <p className="mute sm">{[links.full && "มีลิงก์ไฟล์เต็ม", links.video && "มีลิงก์วิดีโอ"].filter(Boolean).join(" · ") || "วางลิงก์จาก OneDrive หรือ Google Drive"}</p>
            </div>
            <button type="button" className="pill" onClick={() => (setF(links), setError(""), setEditing(true))}>{links.full || links.video ? "แก้ลิงก์" : "ใส่ลิงก์"}</button>
          </li>
          <li className="inf">
            <i aria-hidden="true" />
            <div>
              <h3>เก็บอัลบั้มไว้</h3>
              <p className="mute sm">
                {event.expiresAt ? <>ลบเองวันที่ <b className="sunny">{thaiDate(event.expiresAt)}</b></> : days ? "เริ่มนับเมื่อมีรูปแรก" : "ไม่มีกำหนดลบ"}
                {isFree(event) ? " งานฟรีเลือกวันเองไม่ได้" : event.plan === "signature" && days !== 0 && days <= 30 && " Brand เก็บได้ 90 วัน"}
              </p>
            </div>
            {isFree(event) ? (
              <button type="button" className="pill" onClick={props.onPlans}>เก็บนานขึ้น</button>
            ) : (
              <select aria-label="เก็บอัลบั้มไว้กี่วัน" disabled={busy} value={days} onChange={(e) => void patch({ retentionDays: Number(e.target.value) }, "เปลี่ยนวันเก็บแล้ว")}>
                {daysFor(event.plan, days).map((d) => <option key={d} value={d}>{d === 365 ? "1 ปี" : d ? `${d} วัน` : "ไม่มีกำหนด"}</option>)}
              </select>
            )}
          </li>
        </ol>
        <p className="mute sm fnk">อยากให้ลูกค้าเก็บไว้ตลอด ให้โหลดทุกรูปจากอัลบั้มลงคอมก่อนวันที่ลบ</p>
        <div className="act snd">
          {event.deliveredAt ? <span className="ok">✓ ส่งแล้ว</span> : <span className={ready ? "mute hint" : "mute why"}>{ready ? "ลิงก์เดียวได้ครบทุกอย่าง" : "ส่งได้เมื่อมีรูปในอัลบั้ม"}</span>}
          <span className="sp" />
          <button type="button" className="pill" onClick={() => (void copyText(message, notify), ready && mark())}>คัดลอกข้อความ</button>
          {!ready ? <button type="button" className="go" disabled>ส่งทาง LINE</button> : <a className="go" href={lineShare(message)} target="_blank" rel="noreferrer" onClick={mark}>{event.deliveredAt ? "ส่งอีกครั้งทาง LINE" : "ส่งทาง LINE"}</a>}
        </div>
      </section>
      <section className="pvw">
        <h2>ลูกค้าจะได้รับแบบนี้</h2>
        <div className="guest">
          <Cover src={event.coverUrl || (total && event.photoFullUrl) || standIn(event.kind)} look={event.coverText?.words.trim() ? event.coverText : { ...COVER, font: "plain", x: 50, y: 80, words: `${event.name}\n${event.dateText || ""}` }} />
          <div className="g4">
            {(
              [
                ["รูปทั้งหมด", total ? "ดูและโหลดได้ทุกรูป" : "ยังไม่มีรูป", total],
                ["เลือกเก็บทีละรูป", "บันทึกลงมือถือหรือส่งต่อ", total],
                ["ไฟล์เต็ม", links.full ? "เปิดจากลิงก์ในข้อความ" : "ยังไม่ได้ใส่ลิงก์", links.full],
                ["วิดีโอ", links.video ? "เปิดจากลิงก์ในข้อความ" : "ยังไม่ได้ใส่ลิงก์", links.video],
              ] as const
            ).map(([a, b, on]) => (
              <div key={a} className={on ? "" : "no1"}>
                <b>{a}</b>
                <p>{b}</p>
              </div>
            ))}
          </div>
          <p className="ge">{event.expiresAt ? `เก็บรูปได้ถึง ${thaiDate(event.expiresAt)}` : "เก็บรูปได้ตลอด"}</p>
        </div>
      </section>
      {editing && (
        <Sheet label="ไฟล์เต็มและวิดีโอ" onClose={() => setEditing(false)}>
          <form className="stack" onSubmit={(e) => (e.preventDefault(), void saveLinks())}>
            <h2>ไฟล์เต็มและวิดีโอ</h2>
            <p className="mute">ส่งให้ลูกค้าในข้อความเท่านั้น แขกที่สแกน QR ไม่เห็นลิงก์นี้</p>
            <label className="f">ลิงก์ไฟล์เต็ม<input type="text" inputMode="url" placeholder="https://" value={f.full} onChange={(e) => setF({ ...f, full: e.target.value })} /></label>
            <label className="f">ลิงก์วิดีโอ<input type="text" inputMode="url" placeholder="https://" value={f.video} onChange={(e) => setF({ ...f, video: e.target.value })} /></label>
            {error && <p className="bad" role="alert">{error}</p>}
            <button className="go wide" disabled={busy}>บันทึก</button>
            <button type="button" className="pill wide" onClick={() => setEditing(false)}>ยกเลิก</button>
          </form>
        </Sheet>
      )}
    </main>
  );
}
