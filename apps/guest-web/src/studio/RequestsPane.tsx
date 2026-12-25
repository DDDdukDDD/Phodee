import { useState } from "react";
import { thaiDate } from "../lib/guest";
import { api, type Plan } from "./api";
import { Dialog } from "./Dialog";
import { baht, planName, PLANS } from "./PlansPane";

export interface PlanRequest {
  id: string;
  eventName: string;
  plan: Plan;
  contact: string;
  status: "waiting" | "opened" | "declined";
  createdAt: string;
  doneAt: string | null;
  studio: string | null;
  email: string | null;
  /** The event's plan today; null when the event was deleted. */
  nowPlan: Plan | null;
  expiresAt: string | null;
  archivedAt: string | null;
  /** Events this studio opened with the pack of five in the last 12 months. */
  packUsed: number;
}

const price = (id: Plan) => {
  const p = PLANS.find((x) => x.id === id);
  return p ? `${p.from ? "เริ่ม " : ""}${baht(p.price)}` : "";
};

/** Only for the person who runs Phodee: opens events once their money has arrived. */
export function RequestsPane(props: {
  requests: PlanRequest[] | null;
  onChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { notify } = props;
  const [asking, setAsking] = useState<{ row: PlanRequest; act: "open" | "decline" } | null>(null);
  const [busy, setBusy] = useState(false);
  const waiting = (props.requests || []).filter((r) => r.status === "waiting");
  const done = (props.requests || []).filter((r) => r.status !== "waiting");

  const settle = async () => {
    if (!asking) return;
    const { row, act } = asking;
    setBusy(true);
    try {
      await api(`/plan-requests/${row.id}/${act}`, "POST", { plan: row.plan });
      notify(act === "open" ? `เปิด ${row.eventName} เป็นงานจริงแล้ว` : `ปิดคำขอของ ${row.eventName} แล้ว`);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setAsking(null);
      setBusy(false);
      await props.onChanged();
    }
  };

  return (
    <div className="pane plans">
      <h1>คำขอเปิดงาน</h1>
      <p className="mute">หน้านี้มีแต่คุณที่เห็น ตรวจว่าเงินเข้าแล้วก่อนกดเปิดงาน</p>

      {!props.requests ? (
        <p className="mute">กำลังโหลด</p>
      ) : waiting.length === 0 ? (
        <p className="mute">ไม่มีคำขอที่รออยู่</p>
      ) : (
        <ul className="asks">
          {waiting.map((r) => (
            <li key={r.id}>
              <div>
                <h2>{r.eventName}</h2>
                <p>
                  <b className="tag">{planName(r.plan)}</b> {price(r.plan)} · {r.studio || "ร้านไม่มีชื่อ"}
                </p>
                <p>
                  ติดต่อกลับ <b>{r.contact}</b>
                  {r.email && ` · ${r.email}`}
                </p>
                <p className="small mute">
                  ขอเมื่อ {thaiDate(r.createdAt)}
                  {r.nowPlan && r.nowPlan !== "trial" && ` · ตอนนี้ใช้ ${planName(r.nowPlan)}`}
                  {!r.archivedAt && r.expiresAt && ` · รูปจะถูกลบ ${thaiDate(r.expiresAt)}`}
                </p>
                {r.plan === "pack" && (
                  <p className="small">ร้านนี้เปิดด้วยแพ็กเหมาไปแล้ว {r.packUsed} งานใน 12 เดือน (หนึ่งแพ็กได้ 5 งาน)</p>
                )}
                {r.archivedAt && <p className="small bad">รูปของงานนี้ถูกลบไปแล้ว คุยกับร้านก่อนรับเงิน</p>}
              </div>
              <div className="ask-acts">
                <button className="go fit" onClick={() => setAsking({ row: r, act: "open" })}>
                  ได้รับเงินแล้ว เปิดงาน
                </button>
                <button className="txt" onClick={() => setAsking({ row: r, act: "decline" })}>
                  ไม่เปิด
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section>
          <h2>จัดการแล้ว</h2>
          <ul className="asks done">
            {done.map((r) => (
              <li key={r.id}>
                <div>
                  <b>{r.eventName}</b> · {r.studio || "ร้านไม่มีชื่อ"}
                  <p className="small mute">
                    {planName(r.plan)} · {r.status === "opened" ? "เปิดแล้ว" : "ไม่ได้เปิด"} {r.doneAt && thaiDate(r.doneAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {asking && (
        <Dialog
          title={asking.act === "open" ? `เปิด ${asking.row.eventName}` : `ไม่เปิด ${asking.row.eventName}`}
          onClose={() => setAsking(null)}
        >
          <div className="stack pay">
            {asking.act === "open" ? (
              <p>
                ได้รับเงินค่า <b>{planName(asking.row.plan)}</b> ({price(asking.row.plan)}) จาก{" "}
                {asking.row.studio || "ร้านนี้"} แล้วใช่ไหม เปิดแล้วกลับเป็นงานทดลองไม่ได้
              </p>
            ) : (
              <p>งานนี้จะยังเป็นงานทดลองหรือแพ็กเกจเดิม ร้านส่งคำขอใหม่ได้ ระบบไม่ได้แจ้งร้าน กรุณาบอกร้านเอง</p>
            )}
            <button className="go" disabled={busy} onClick={() => void settle()}>
              {busy ? "กำลังบันทึก" : asking.act === "open" ? "ใช่ เปิดงานจริง" : "ปิดคำขอนี้"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
