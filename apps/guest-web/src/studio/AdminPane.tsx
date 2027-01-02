import { useCallback, useEffect, useState, type FormEvent } from "react";
import { thaiDate } from "../lib/guest";
import { cleanOffer, type Offer } from "../lib/offer";
import { api, type Plan } from "./api";
import { Dialog } from "./Dialog";
import { planName, PLANS } from "./PlansPane";
import { RequestsPane, type PlanRequest } from "./RequestsPane";
import { dayAndClock } from "./when";

type Part = "overview" | "members" | "requests" | "settings";
type Notify = (m: string) => void;
const n = (v: unknown) => Number(v || 0).toLocaleString("th-TH");

/** Only for the person who runs Phodee. Numbers and accounts; never a customer's photos. */
export function AdminPane(props: { requests: PlanRequest[] | null; asks: number; onChanged: () => Promise<void>; notify: Notify }) {
  const [part, setPart] = useState<Part>(props.asks ? "requests" : "overview");
  const parts: [Part, string][] = [
    ["overview", "ภาพรวม"],
    ["members", "สมาชิก"],
    ["requests", props.asks ? `คำขอเปิดงาน ${props.asks}` : "คำขอเปิดงาน"],
    ["settings", "ตั้งค่า"],
  ];
  return (
    <div className="pane plans admin">
      <div>
        <h1>ผู้ดูแล Phodee</h1>
        <p className="mute">หน้านี้มีแต่คุณที่เห็น มีแค่ตัวเลขและข้อมูลบัญชี ไม่มีรูปของลูกค้า</p>
      </div>
      <div className="kinds-row" role="group" aria-label="ส่วนของหน้าผู้ดูแล">
        {parts.map(([id, label]) => (
          <button type="button" key={id} aria-pressed={part === id} onClick={() => setPart(id)}>
            {label}
          </button>
        ))}
      </div>
      {part === "overview" && <Overview />}
      {part === "members" && <Members notify={props.notify} onChanged={props.onChanged} />}
      {part === "requests" && <RequestsPane requests={props.requests} onChanged={props.onChanged} notify={props.notify} />}
      {part === "settings" && <Settings notify={props.notify} />}
    </div>
  );
}

/** Loads once, and again when asked. */
function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setData(await api<T>(path));
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }, [path]);
  useEffect(() => void load(), [load]);
  return { data, error, load };
}
const Wait = ({ error, load }: { error: string; load: () => Promise<void> }) =>
  error ? (
    <p className="bad" role="alert">
      {error}{" "}
      <button type="button" className="txt" onClick={() => void load()}>
        ลองใหม่
      </button>
    </p>
  ) : (
    <p className="mute">กำลังโหลด</p>
  );

const STEPS = [
  ["joined", "สมัคร"],
  ["made", "ทำการ์ด"],
  ["opened", "มีคนเปิดการ์ด"],
  ["asked", "ขอเปิดงาน"],
  ["paid", "จ่ายแล้ว"],
  ["again", "ใช้เกิน 1 งาน"],
] as const;
type Row = Record<(typeof STEPS)[number][0], number>;

function Overview() {
  const { data: d, error, load } = useLoad<{
    total: Row;
    weeks: (Row & { week: string })[];
    events: number;
    firstEvents: number;
    photos7: number;
    cards7: number;
    usedBytes: number;
    quotaBytes: number;
  }>("/manage/overview");
  if (!d) return <Wait error={error} load={load} />;
  const gb = (b: number) => (b / 1024 ** 3).toFixed(2);
  return (
    <>
      <section>
        <h2>คนที่สมัครไปถึงขั้นไหน</h2>
        <p className="small mute">นับตามสัปดาห์ที่สมัคร ช่องไหนตัวเลขลดลงมาก แปลว่าคนหยุดที่ขั้นนั้น ไม่นับบัญชีของคุณ</p>
        <div className="wide-table">
          <table className="paid">
            <thead>
              <tr>
                <th>สมัครในสัปดาห์</th>
                {STEPS.map(([k, label]) => (
                  <th key={k}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="sum">
                <td>ทั้งหมด</td>
                {STEPS.map(([k]) => (
                  <td key={k}>
                    {n(d.total[k])}
                    {k !== "joined" && d.total.joined > 0 && <small className="mute"> {Math.round((d.total[k] / d.total.joined) * 100)}%</small>}
                  </td>
                ))}
              </tr>
              {d.weeks.map((w) => (
                <tr key={w.week}>
                  <td>{thaiDate(w.week)}</td>
                  {STEPS.map(([k]) => (
                    <td key={k}>{n(w[k])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>ตอนนี้</h2>
        <table className="paid">
          <tbody>
            <tr>
              <td>งานที่ยังเปิดอยู่</td>
              <td>{n(d.events)} งาน</td>
            </tr>
            <tr>
              <td>งานแรกฟรีที่ใช้ไป</td>
              <td>{n(d.firstEvents)} งาน</td>
            </tr>
            <tr>
              <td>7 วันที่ผ่านมา</td>
              <td>
                {n(d.photos7)} รูป · การ์ด {n(d.cards7)} ใบ
              </td>
            </tr>
            <tr>
              <td>พื้นที่เก็บรูป</td>
              <td className={d.usedBytes > d.quotaBytes * 0.8 ? "bad" : undefined}>
                {gb(d.usedBytes)} จาก {gb(d.quotaBytes)} GB ที่ใช้ฟรี
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </>
  );
}

interface Member {
  id: string;
  email: string;
  createdAt: string;
  name: string;
  suspendedAt: string;
  own: number;
  events: number;
  cards: number;
  paid: number;
  lastPhoto: string | null;
}
interface Page {
  members: Member[];
  total: number;
  next: number | null;
}

function Members({ notify, onChanged }: { notify: Notify; onChanged: () => Promise<void> }) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState("");
  const [asking, setAsking] = useState<{ member: Member; act: "suspend" | "delete" } | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setQ(typed.trim()), 300);
    return () => window.clearTimeout(t);
  }, [typed]);
  useEffect(() => {
    let gone = false;
    api<Page>(`/manage/members?q=${encodeURIComponent(q)}`)
      .then((d) => {
        if (gone) return;
        setPage(d);
        setError("");
      })
      .catch((err) => !gone && setError((err as Error).message));
    return () => {
      gone = true;
    };
  }, [q, round]);
  const reload = async () => {
    setRound((x) => x + 1);
    await onChanged();
  };
  const more = async () => {
    if (!page?.next) return;
    try {
      const d = await api<Page>(`/manage/members?q=${encodeURIComponent(q)}&from=${page.next}`);
      const have = new Set(page.members.map((m) => m.id));
      setPage({ ...d, members: [...page.members, ...d.members.filter((m) => !have.has(m.id))] });
    } catch (err) {
      notify((err as Error).message);
    }
  };

  return (
    <section>
      <label className="field find">
        ค้นหาจากอีเมลหรือชื่อร้าน
        <input id="member-find" type="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      {!page ? (
        !error && <p className="mute">กำลังโหลด</p>
      ) : (
        <>
          <p className="small mute">{page.total ? `${n(page.total)} บัญชี ใหม่สุดอยู่บน` : "ไม่พบบัญชี"}</p>
          <ul className="asks">
            {page.members.map((m) => (
              <li key={m.id}>
                <div>
                  <h2>{m.email}</h2>
                  <p>
                    {m.name || "ยังไม่ได้ตั้งชื่อร้าน"}
                    {Boolean(m.own) && <b className="tag">บัญชีของคุณ</b>}
                    {m.suspendedAt && <b className="tag stop">ระงับอยู่</b>}
                  </p>
                  <p className="small mute">
                    สมัคร {thaiDate(m.createdAt)} · {n(m.events)} งาน · การ์ด {n(m.cards)} ใบ
                    {m.paid > 0 && ` · จ่ายแล้ว ${n(m.paid)} งาน`}
                    {m.lastPhoto && ` · รูปล่าสุด ${thaiDate(m.lastPhoto)}`}
                  </p>
                </div>
                <div className="ask-acts">
                  <button type="button" className="s-pill" aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? "" : m.id)}>
                    {open === m.id ? "ปิด" : "จัดการ"}
                  </button>
                </div>
                {open === m.id && (
                  <div className="member">
                    <MemberEvents id={m.id} notify={notify} onChanged={reload} />
                    {!m.own && (
                      <div className="ask-acts">
                        <button type="button" className="txt" onClick={() => setAsking({ member: m, act: "suspend" })}>
                          {m.suspendedAt ? "เลิกระงับบัญชี" : "ระงับบัญชี"}
                        </button>
                        <button type="button" className="txt bad" onClick={() => setAsking({ member: m, act: "delete" })}>
                          ลบบัญชี
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {page.next && (
            <button type="button" className="txt" onClick={() => void more()}>
              ดูเพิ่ม
            </button>
          )}
        </>
      )}
      {asking?.act === "suspend" && <Suspend member={asking.member} notify={notify} onClose={() => setAsking(null)} onDone={reload} />}
      {asking?.act === "delete" && <Remove member={asking.member} notify={notify} onClose={() => setAsking(null)} onDone={reload} />}
    </section>
  );
}

interface MemberEvent {
  id: string;
  name: string;
  dateText: string;
  plan: Plan;
  expiresAt: string | null;
  archivedAt: string | null;
  photos: number;
  cards: number;
}

function MemberEvents({ id, notify, onChanged }: { id: string; notify: Notify; onChanged: () => Promise<void> }) {
  const { data, error, load } = useLoad<{ events: MemberEvent[] }>(`/manage/members/${id}`);
  const [giving, setGiving] = useState<MemberEvent | null>(null);
  const [plan, setPlan] = useState<Plan>("signature");
  const [busy, setBusy] = useState(false);
  const run = async (path: string, body: unknown, said: string) => {
    setBusy(true);
    try {
      await api(path, "POST", body);
      notify(said);
      setGiving(null);
      await load();
      await onChanged();
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!data) return <Wait error={error} load={load} />;
  if (!data.events.length) return <p className="mute">ยังไม่มีงาน</p>;
  return (
    <>
      <ul className="asks done">
        {data.events.map((e) => (
          <li key={e.id}>
            <div>
              <b>{e.name}</b> <span className="tag">{planName(e.plan)}</span>
              <p className="small mute">
                {[e.dateText, `${n(e.photos)} รูป`, `การ์ด ${n(e.cards)} ใบ`, e.archivedAt ? "ลบรูปแล้ว" : e.expiresAt ? `เก็บถึง ${thaiDate(e.expiresAt)}` : ""].filter(Boolean).join(" · ")}
              </p>
            </div>
            {!e.archivedAt && (
              <div className="ask-acts">
                <button type="button" className="txt" disabled={busy} onClick={() => setGiving(e)}>
                  เปิดงานให้ฟรี
                </button>
                {e.expiresAt &&
                  [7, 30].map((days) => (
                    <button type="button" className="txt" key={days} disabled={busy} onClick={() => void run(`/manage/events/${e.id}/extend`, { days }, `เก็บรูปของ ${e.name} เพิ่มอีก ${days} วัน`)}>
                      เก็บเพิ่ม {days} วัน
                    </button>
                  ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {giving && (
        <Dialog title={`เปิด ${giving.name} ให้ฟรี`} onClose={() => setGiving(null)}>
          <div className="stack pay">
            <label className="field">
              แพ็กเกจที่ให้
              <select id="give-plan" value={plan} onChange={(e) => setPlan(e.target.value as Plan)}>
                {PLANS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} เก็บรูป {p.days} วัน
                  </option>
                ))}
              </select>
            </label>
            <p className="small mute">ไม่นับเป็นงานที่จ่ายเงินในหน้าภาพรวม เปิดแล้วเปลี่ยนกลับเป็นงานฟรีไม่ได้</p>
            <button type="button" className="go" disabled={busy} onClick={() => void run(`/manage/events/${giving.id}/open`, { plan }, `เปิด ${giving.name} แล้ว`)}>
              เปิดงานให้
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

interface Ask {
  member: Member;
  notify: Notify;
  onClose: () => void;
  onDone: () => Promise<void>;
}

function Suspend({ member: m, notify, onClose, onDone }: Ask) {
  const [busy, setBusy] = useState(false);
  const on = !m.suspendedAt;
  return (
    <Dialog title={on ? "ระงับบัญชี" : "เลิกระงับบัญชี"} onClose={onClose}>
      <div className="stack">
        <p>
          <b>{m.email}</b>{" "}
          {on ? "และผู้ช่วยจะถูกออกจากระบบทันที และเข้าใหม่ไม่ได้ รูปและลิงก์ที่ส่งให้แขกไปแล้วยังเปิดได้จนครบกำหนด" : "จะกลับมาเข้าระบบได้ตามเดิม"}
        </p>
        <button
          type="button"
          className="go"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/manage/members/${m.id}/suspend`, "POST", { on });
              notify(on ? "ระงับบัญชีแล้ว" : "เลิกระงับแล้ว");
              await onDone();
              onClose();
            } catch (err) {
              notify((err as Error).message);
              setBusy(false);
            }
          }}
        >
          {on ? "ระงับบัญชีนี้" : "เลิกระงับ"}
        </button>
      </div>
    </Dialog>
  );
}

function Remove({ member: m, notify, onClose, onDone }: Ask) {
  const [email, setEmail] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [error, setError] = useState("");
  const remove = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLeft(m.events);
    try {
      // The server empties one event each time, so a big account is not cut off half way.
      for (let now = 1; now > 0; ) {
        now = (await api<{ left: number }>(`/manage/members/${m.id}/delete`, "POST", { email })).left;
        setLeft(now);
      }
      notify("ลบบัญชีแล้ว");
      await onDone();
      onClose();
    } catch (err) {
      setError(`${(err as Error).message}${(err as { status?: number }).status === 400 ? "" : " กดอีกครั้งเพื่อลบต่อ"}`);
      setLeft(null);
      void onDone();
    }
  };
  return (
    <Dialog title="ลบบัญชี" onClose={onClose}>
      <form className="stack" onSubmit={(e) => void remove(e)}>
        <p>
          งาน {n(m.events)} งาน รูป การ์ด และอัลบั้มทั้งหมดของ <b>{m.email}</b> จะถูกลบถาวร ลิงก์และ QR ที่ส่งให้แขกไปแล้วจะเปิดไม่ได้ กู้คืนไม่ได้
        </p>
        <label className="field">
          พิมพ์อีเมลของบัญชีนี้เพื่อยืนยัน
          <input id="delete-email" type="text" inputMode="email" autoComplete="off" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        <button className="go" disabled={left !== null || email.trim().toLowerCase() !== m.email}>
          {left !== null ? `กำลังลบ เหลือ ${n(left)} งาน` : "ลบถาวร"}
        </button>
      </form>
    </Dialog>
  );
}

interface Logged {
  id: number;
  at: string;
  action: string;
  detail: string;
  email: string | null;
}
const WORDS: Record<string, string> = { trialPhotos: "รูปต่องานทดลอง", trialDays: "วันเก็บรูป", firstFree: "งานแรกฟรี", firstPhotos: "รูปของงานแรก", line: "LINE", operator: "ชื่อผู้ให้บริการ", email: "อีเมลติดต่อ", true: "เปิด", false: "ปิด" };
const inThai = (s: string) => s.replace(/\b(trialPhotos|trialDays|firstFree|firstPhotos|line|operator|email|true|false)\b/g, (w) => WORDS[w]);

function Settings({ notify }: { notify: Notify }) {
  const { data, error, load } = useLoad<{ offer: Offer; log: Logged[] }>("/manage/settings");
  const [f, setF] = useState<Record<Exclude<keyof Offer, "firstFree">, string> & { firstFree: boolean } | null>(null);
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const fill = (o: Offer) => setF({ firstFree: o.firstFree, firstPhotos: String(o.firstPhotos), trialPhotos: String(o.trialPhotos), trialDays: String(o.trialDays), line: o.line, operator: o.operator, email: o.email });
  useEffect(() => {
    if (data && !f) fill(data.offer);
  }, [data]);
  if (!data || !f) return <Wait error={error} load={load} />;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBad("");
    try {
      const { offer } = await api<{ offer: Offer }>("/manage/settings", "PATCH", {
        ...cleanOffer({ ...f, line: undefined, operator: undefined, email: undefined }, data.offer),
        line: f.line.trim(),
        operator: f.operator.trim(),
        email: f.email.trim(),
      });
      fill(offer);
      notify("บันทึกแล้ว มีผลภายใน 1 นาที");
      await load();
    } catch (err) {
      setBad((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const number = (key: "firstPhotos" | "trialPhotos" | "trialDays", label: string, min: number, max: number) => (
    <label className="field">
      {label}
      <input id={`offer-${key}`} type="number" inputMode="numeric" required min={min} max={max} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
      <span className="small mute">
        {n(min)} ถึง {n(max)}
      </span>
    </label>
  );
  return (
    <>
      <form className="stack offer" onSubmit={(e) => void save(e)}>
        <h2>สิ่งที่ให้ใช้ฟรี</h2>
        <label className="check">
          <input id="offer-firstFree" type="checkbox" checked={f.firstFree} onChange={(e) => setF({ ...f, firstFree: e.target.checked })} />
          <span>
            <b>งานแรกฟรี ใช้กับงานจริงได้</b>
            <span className="small mute">ปิดแล้วคนที่สมัครใหม่จะเริ่มที่แบบทดลอง คนที่ได้ไปแล้วยังใช้ต่อได้</span>
          </span>
        </label>
        <div className="two">
          {number("firstPhotos", "รูปของงานแรกฟรี", 50, 1000)}
          {number("trialPhotos", "รูปต่องานทดลอง", 10, 200)}
          {number("trialDays", "เก็บรูปงานฟรีไว้กี่วัน", 1, 30)}
        </div>
        <h2>ข้อมูลติดต่อบนเว็บ</h2>
        <div className="two">
          <label className="field">
            LINE ให้ลูกค้าติดต่อ
            <input id="offer-line" maxLength={31} autoComplete="off" autoCapitalize="none" placeholder="เช่น @phodee" value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} />
            <span className="small mute">เว้นว่างไว้ ปุ่ม LINE จะไม่แสดง</span>
          </label>
          <label className="field">
            ชื่อผู้ให้บริการ
            <input id="offer-operator" maxLength={100} autoComplete="off" placeholder="ชื่อ-นามสกุล หรือชื่อบริษัท" value={f.operator} onChange={(e) => setF({ ...f, operator: e.target.value })} />
            <span className="small mute">ทุกคนเห็นชื่อนี้ในหน้าความเป็นส่วนตัวและข้อตกลง</span>
          </label>
          <label className="field">
            อีเมลติดต่อ
            <input id="offer-email" type="email" maxLength={100} autoComplete="off" placeholder="เช่น hello@phodee.com" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <span className="small mute">ทุกคนเห็นอีเมลนี้ ใส่ครบทั้งชื่อและอีเมล สองหน้านั้นจึงจะเปิด</span>
          </label>
        </div>
        {bad && (
          <p className="bad" role="alert">
            {bad}
          </p>
        )}
        <p className="small mute">จำนวนรูปมีผลกับทุกงานฟรีทันที จำนวนวันมีผลกับงานที่สร้างใหม่ ราคาแพ็กเกจแก้จากหน้านี้ไม่ได้</p>
        <button className="go fit" disabled={busy}>
          {busy ? "กำลังบันทึก" : "บันทึก"}
        </button>
      </form>
      <section>
        <h2>สิ่งที่ทำไปล่าสุด</h2>
        {data.log.length === 0 ? (
          <p className="mute">ยังไม่มีรายการ</p>
        ) : (
          <ul className="asks done">
            {data.log.map((l) => (
              <li key={l.id}>
                <div>
                  <b>{l.action}</b>
                  {l.email && ` · ${l.email}`}
                  <p className="small mute">{[dayAndClock(l.at), inThai(l.detail)].filter(Boolean).join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
