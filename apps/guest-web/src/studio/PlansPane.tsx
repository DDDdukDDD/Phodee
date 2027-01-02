import { useState } from "react";
import { parseEventDate } from "../lib/event-date";
import { thaiDate } from "../lib/guest";
import { lineLink } from "../lib/offer";
import { baht, PACK, PACK_EACH, PACK_SAVES, PRICE } from "../lib/prices";
import { FACE_FIND } from "../lib/features";
import { useOffer } from "../lib/useOffer";
import { api, isFree, room, type Plan, type StudioEvent } from "./api";
import { Dialog } from "./Dialog";
import { AllFeatures } from "../AllFeatures";

type Paid = Exclude<Plan, "trial" | "first">;

export const PLANS: { id: Paid; name: string; price: number; from?: boolean; per: string; days: number; points: string[] }[] = [
  {
    id: "signature",
    name: "Signature",
    price: PRICE.signature,
    per: "ต่องาน",
    days: 30,
    points: ["รูปและแขกไม่จำกัด", "แต่งรูป และตั้งโทนทั้งงาน", "การ์ด 16 แบบ ใส่โลโก้ได้", "การ์ดไม่มีคำว่า “ตัวอย่าง”", "อัลบั้มเก็บ 30 วัน"],
  },
  {
    id: "brand",
    name: "Brand",
    price: PRICE.brand,
    per: "ต่องาน",
    days: 90,
    points: ["ทุกอย่างใน Signature", FACE_FIND, "ใส่ LUT ของคุณเอง", "ปุ่มให้ติดต่อหรือจองคิวคุณ บนหน้ารับรูป", "อัลบั้มเก็บ 90 วัน"],
  },
  {
    id: "pack",
    name: `เหมา ${PACK} งาน`,
    price: PRICE.pack,
    per: `ตกงานละ ${PACK_EACH}`,
    days: 90,
    points: [`ใช้ได้ ${PACK} งานภายใน 12 เดือน`, "เหมือน Brand ทุกงาน", `ประหยัด ${PACK_SAVES}`, "เหมาะกับคนที่จัดงานบ่อย"],
  },
  {
    id: "company",
    name: "งานบริษัท",
    price: PRICE.company,
    from: true,
    per: "ต่องาน",
    days: 90,
    points: ["ทุกอย่างใน Brand", "กรอบสีและโลโก้บริษัท", "ซ่อนชื่อ Phodee บนหน้ารับรูป", "อัลบั้มเก็บ 90 วัน"],
  },
];

export const planName = (p?: Plan) => p === "first" ? "งานแรกฟรี" : (p === "trial" || !p ? "ทดลองฟรี" : PLANS.find((x) => x.id === p)?.name || p);

export function PlansPane(props: {
  event: StudioEvent | null;
  events: StudioEvent[];
  total: number;
  onChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { event, notify } = props;
  const [buying, setBuying] = useState<(typeof PLANS)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [contact, setContact] = useState("");
  const [date, setDate] = useState("");
  const offer = useOffer();
  const free = isFree(event);
  const first = event?.plan === "first";
  const quota = room(event, props.total);
  const paid = props.events.filter((e) => e.plan && !isFree(e));

  const asked = event?.askedPlan || null;

  const ask = async () => {
    if (!event || !buying) return;
    setBusy(true);
    try {
      if (!event.dateText && date.trim()) await api(`/events/${event.id}`, "PATCH", { dateText: date, ...(!event.subtitle && { subtitle: date }) });
      await api(`/events/${event.id}/plan`, "POST", { plan: buying.id, contact });
      await props.onChanged();
      notify("ส่งคำขอแล้ว เราจะติดต่อกลับเรื่องการจ่ายเงิน");
      setBuying(null);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!event) return;
    setBusy(true);
    try {
      await api(`/events/${event.id}/plan`, "DELETE");
      await props.onChanged();
      notify("ยกเลิกคำขอแล้ว");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pane plans">
      <h1>แพ็กเกจ</h1>

      {event && (
        <section className={free ? "now trial-now" : "now"}>
          <div>
            <p className="small mute">งานที่กำลังทำ</p>
            <h2>{event.name}</h2>
            <p>
              <b className="tag">{planName(event.plan)}</b>{" "}
              {quota
                ? `ใช้แล้ว ${props.total} จาก ${quota.base} รูป · ${first ? "การ์ดมีชื่อ Phodee เล็กๆ ที่ขอบล่าง" : "การ์ดมีคำว่า “ตัวอย่าง”"}`
                : `${event.photoCount || 0} รูป · ไม่จำกัด`}
              {event.expiresAt && ` · อัลบั้มถึง ${thaiDate(event.expiresAt)}`}
            </p>
          </div>
          {asked && (
            <div className="asked" role="status">
              <p>
                <b>ส่งคำขอ {planName(asked)} แล้ว</b> เราจะติดต่อกลับเรื่องการจ่ายเงิน และเปิดงานให้เมื่อได้รับเงิน
                {free && " ระหว่างนี้ยังใช้แบบฟรีต่อได้"}
              </p>
              <button className="txt" disabled={busy} onClick={() => void cancel()}>
                ยกเลิกคำขอ
              </button>
            </div>
          )}
          {first && !asked && <p className="small mute">งานนี้ใช้จริงได้เลยโดยไม่ต้องจ่าย เปิดงานจริงเมื่ออยากได้รูปไม่จำกัด เก็บนานขึ้น หรือไม่มีชื่อ Phodee บนการ์ด</p>}
          {event.plan === "trial" && !asked && <p className="small mute">เลือกแพ็กเกจด้านล่างเพื่อเปิดงานนี้เป็นงานจริง ขอไว้ก่อนวันงาน เพราะเราเปิดให้หลังได้รับเงิน</p>}
        </section>
      )}

      <ul className="plan-cards">
        {PLANS.map((p) => {
          const mine = event?.plan === p.id;
          return (
            <li key={p.id} className={p.id === "brand" ? "pop" : undefined}>
              {p.id === "brand" && <i>แนะนำ</i>}
              <h2>{p.name}</h2>
              <p className="price">
                {p.from && <small>เริ่ม </small>}
                {baht(p.price)}
                <small> {p.per}</small>
              </p>
              <ul>
                {p.points.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <button
                className={p.id === "brand" ? "go" : "go quiet"}
                disabled={!event || mine || asked === p.id}
                onClick={() => setBuying(p)}
              >
                {mine ? "งานนี้ใช้อยู่" : asked === p.id ? "ส่งคำขอแล้ว" : asked ? "เปลี่ยนคำขอเป็นแพ็กนี้" : free ? "เปิดงานนี้ด้วยแพ็กนี้" : "เปลี่ยนเป็นแพ็กนี้"}
              </button>
            </li>
          );
        })}
      </ul>
      <AllFeatures />
      <p className="small mute">
        {offer.firstFree && `งานแรกฟรี ${offer.firstPhotos} รูป ใช้กับงานจริงได้ · `}
        {offer.firstFree ? "งานต่อไปทดลองฟรี" : "ทดลองฟรีทุกงาน"} {offer.trialPhotos} รูป การ์ดมีคำว่า “ตัวอย่าง” · อัลบั้มงานฟรีเก็บ {offer.trialDays} วัน · จ่ายด้วยพร้อมเพย์หรือโอนเงินหลังส่งคำขอ
        {offer.line && (
          <>
            {" · มีคำถาม "}
            <a href={lineLink(offer.line)} target="_blank" rel="noreferrer">
              ทัก LINE {offer.line}
            </a>
          </>
        )}
      </p>

      <section>
        <h2>งานที่เปิดแล้ว</h2>
        {paid.length === 0 ? (
          <p className="mute">ยังไม่มีงานที่เปิดเป็นงานจริง</p>
        ) : (
          <table className="paid">
            <thead>
              <tr>
                <th>งาน</th>
                <th>แพ็กเกจ</th>
                <th>รูป</th>
                <th>อัลบั้มถึง</th>
              </tr>
            </thead>
            <tbody>
              {paid.map((e) => (
                <tr key={e.id}>
                  <td>{e.name}</td>
                  <td>{planName(e.plan)}</td>
                  <td>{e.photoCount || 0}</td>
                  <td>{e.archivedAt ? "ลบรูปแล้ว" : e.expiresAt ? thaiDate(e.expiresAt) : "ไม่มีกำหนด"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {buying && event && (
        <Dialog title={`เปิด ${event.name} ด้วย ${buying.name}`} onClose={() => setBuying(null)}>
          <form
            className="stack pay"
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
          >
            <p>
              ยอดชำระ <b>{buying.from && "เริ่ม "}{baht(buying.price)}</b> · อัลบั้มเก็บ {buying.days} วันหลังวันงาน
            </p>
            <ol className="how">
              <li>ส่งคำขอ ตอนนี้ยังไม่ต้องจ่าย</li>
              <li>เราติดต่อกลับพร้อมวิธีจ่ายด้วยพร้อมเพย์หรือโอนเงิน</li>
              <li>ได้รับเงินแล้ว เราเปิดงานจริงให้</li>
            </ol>
            <label className="field">
              เบอร์โทรหรือ LINE ID ที่ให้เราติดต่อกลับ
              <input id="plan-contact" required minLength={3} maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)} />
            </label>
            {!event.dateText && (
              <label className="field">
                วันที่จัดงาน
                <input id="plan-date" maxLength={40} placeholder="20 ธันวาคม 2026" value={date} onChange={(e) => setDate(e.target.value)} />
                <span className={date.trim() && parseEventDate(date) === null ? "small bad" : "small mute"}>
                  {date.trim() && parseEventDate(date) === null ? "อ่านวันที่ไม่ออก ลองพิมพ์แบบ 20 ธันวาคม 2026" : `ใช้นับ ${buying.days} วันที่เก็บอัลบั้ม ถ้าไม่ใส่จะนับจากวันที่เปิดงานจริง`}
                </span>
              </label>
            )}
            {buying.id === "pack" && <p className="small mute">ถ้าจ่ายแพ็กเหมาไว้แล้วและยังใช้ไม่ครบ {PACK} งาน ส่งคำขอได้เลย ไม่ต้องจ่ายซ้ำ</p>}
            {free && <p className="small mute">การ์ดที่ส่งไปก่อนเปิดงานจริงจะยังมี{first ? "ชื่อ Phodee" : "คำว่า “ตัวอย่าง”"} การ์ดที่ทำหลังจากนั้นจะไม่มี</p>}
            <button className="go" disabled={busy}>
              {busy ? "กำลังส่ง" : "ส่งคำขอเปิดงาน"}
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
