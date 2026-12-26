import { useState } from "react";
import { parseEventDate } from "../lib/event-date";
import { thaiDate } from "../lib/guest";
import { api, TRIAL_PHOTOS, type Plan, type StudioEvent } from "./api";
import { Dialog } from "./Dialog";

type Paid = Exclude<Plan, "trial">;

export const PLANS: { id: Paid; name: string; price: number; from?: boolean; per: string; days: number; points: string[] }[] = [
  {
    id: "signature",
    name: "Signature",
    price: 390,
    per: "ต่องาน",
    days: 30,
    points: ["รูปไม่จำกัด", "การ์ดไม่มีคำว่า “ตัวอย่าง”", "อัลบั้มแขกเก็บ 30 วัน"],
  },
  {
    id: "brand",
    name: "Brand",
    price: 590,
    per: "ต่องาน",
    days: 90,
    points: ["ทุกอย่างใน Signature", "ชื่อร้านและปุ่มจองคิวบนหน้าแขก", "อัลบั้มแขกเก็บ 90 วัน"],
  },
  {
    id: "pack",
    name: "เหมา 5 งาน",
    price: 1490,
    per: "ตกงานละ ฿298",
    days: 30,
    points: ["ใช้ได้ 5 งานภายใน 12 เดือน", "เหมือน Signature ทุกงาน", "เหมาะกับร้านที่รับงานทุกเดือน"],
  },
  {
    id: "company",
    name: "งานบริษัท",
    price: 1500,
    from: true,
    per: "ต่องาน",
    days: 90,
    points: ["กรอบสีและโลโก้บริษัท", "ซ่อนชื่อ Phodee บนหน้าแขก", "ใบกำกับภาษีในนามบริษัท · อัลบั้ม 90 วัน"],
  },
];

export const baht = (n: number) => `฿${n.toLocaleString("th-TH")}`;
export const planName = (p?: Plan) => (p === "trial" || !p ? "ทดลองฟรี" : PLANS.find((x) => x.id === p)?.name || p);

export function PlansPane(props: {
  event: StudioEvent | null;
  events: StudioEvent[];
  onChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { event, notify } = props;
  const [buying, setBuying] = useState<(typeof PLANS)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [contact, setContact] = useState("");
  const [date, setDate] = useState("");
  const [charge, setCharge] = useState("3500");
  const trial = event?.plan === "trial";
  const paid = props.events.filter((e) => e.plan && e.plan !== "trial");
  const sell = Number(charge.replace(/[^\d]/g, "")) || 0;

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
        <section className={trial ? "now trial-now" : "now"}>
          <div>
            <p className="small mute">งานที่กำลังทำ</p>
            <h2>{event.name}</h2>
            <p>
              <b className="tag">{planName(event.plan)}</b>{" "}
              {trial
                ? `ใช้แล้ว ${Math.min(event.photoCount || 0, TRIAL_PHOTOS)} จาก ${TRIAL_PHOTOS} รูป · การ์ดมีคำว่า “ตัวอย่าง”`
                : `${event.photoCount || 0} รูป · ไม่จำกัด`}
              {event.expiresAt && ` · อัลบั้มถึง ${thaiDate(event.expiresAt)}`}
            </p>
          </div>
          {asked && (
            <div className="asked" role="status">
              <p>
                <b>ส่งคำขอ {planName(asked)} แล้ว</b> เราจะติดต่อกลับเรื่องการจ่ายเงิน และเปิดงานให้เมื่อได้รับเงิน
                {trial && " ระหว่างนี้ยังใช้แบบทดลองต่อได้"}
              </p>
              <button className="txt" disabled={busy} onClick={() => void cancel()}>
                ยกเลิกคำขอ
              </button>
            </div>
          )}
          {trial && !asked && <p className="small mute">เลือกแพ็กเกจด้านล่างเพื่อเปิดงานนี้เป็นงานจริง</p>}
        </section>
      )}

      <ul className="plan-cards">
        {PLANS.map((p) => {
          const mine = event?.plan === p.id;
          return (
            <li key={p.id} className={p.id === "signature" ? "pop" : undefined}>
              {p.id === "signature" && <i>แนะนำ</i>}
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
                className={p.id === "signature" ? "go" : "go quiet"}
                disabled={!event || mine || asked === p.id}
                onClick={() => setBuying(p)}
              >
                {mine ? "งานนี้ใช้อยู่" : asked === p.id ? "ส่งคำขอแล้ว" : asked ? "เปลี่ยนคำขอเป็นแพ็กนี้" : trial ? "เปิดงานนี้ด้วยแพ็กนี้" : "เปลี่ยนเป็นแพ็กนี้"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="small mute">
        ทดลองฟรีทุกงาน: รับได้ {TRIAL_PHOTOS} รูป การ์ดมีคำว่า “ตัวอย่าง” อัลบั้มเก็บ 3 วัน · จ่ายด้วยพร้อมเพย์หรือโอนเงินหลังส่งคำขอ ออกใบกำกับภาษีให้
      </p>

      <section className="kit">
        <h2>ชุดช่วยขาย</h2>
        <p className="mute">ขาย Phodee เป็นบริการเสริมในแพ็กงานแต่ง ใส่ราคาที่ร้านคิดลูกค้า แล้วดูว่าเหลือเท่าไร</p>
        <div className="calc">
          <label className="field">
            ราคาที่คิดลูกค้าต่องาน
            <input id="kit-charge" inputMode="numeric" value={charge} onChange={(e) => setCharge(e.target.value)} />
          </label>
          <p>
            จ่าย Phodee {baht(390)} · <b>ร้านเหลือ {baht(Math.max(0, sell - 390))}</b> ต่องาน
            <br />
            <span className="small mute">ถ้าซื้อเหมา 5 งาน ร้านเหลือ {baht(Math.max(0, sell - 298))} ต่องาน</span>
          </p>
        </div>
        <p className="small mute">คำแนะนำในการขาย: เปิดงานตัวอย่างให้ลูกค้าดูหน้าร้าน แล้วให้ลองสแกน QR ด้วยมือถือตัวเอง</p>
      </section>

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
              ยอดชำระ <b>{buying.from && "เริ่ม "}{baht(buying.price)}</b> · อัลบั้มแขกเก็บ {buying.days} วันหลังวันงาน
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
            {buying.id === "pack" && <p className="small mute">ถ้าจ่ายแพ็กเหมาไว้แล้วและยังใช้ไม่ครบ 5 งาน ส่งคำขอได้เลย ไม่ต้องจ่ายซ้ำ</p>}
            {trial && <p className="small mute">การ์ดที่ส่งไปก่อนเปิดงานจริงจะยังมีคำว่า “ตัวอย่าง” การ์ดที่ทำหลังจากนั้นจะไม่มี</p>}
            <button className="go" disabled={busy}>
              {busy ? "กำลังส่ง" : "ส่งคำขอเปิดงาน"}
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
