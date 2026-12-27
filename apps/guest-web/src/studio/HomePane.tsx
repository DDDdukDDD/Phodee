import { useEffect, useState } from "react";
import { daysUntil, parseEventDate } from "../lib/event-date";
import { thaiDate } from "../lib/guest";
import { UNNAMED } from "../lib/unnamed";
import { useOffer } from "../lib/useOffer";
import { AddPhotos, handheld } from "./AddPhotos";
import { api, isFree, room, type Free, type Role, type StudioEvent } from "./api";
import type { CameraFolder } from "./CameraFolder";
import { Dialog } from "./Dialog";
import { EventForm } from "./EventForm";
import { EventSign } from "./EventSign";
import type { Tab } from "./Frame";
import { Icon } from "./Icon";
import { Invite } from "./Invite";
import { planName } from "./PlansPane";
import { useTicks } from "./PrepPane";
import { SampleTiles, type SampleKind } from "./Samples";
import type { Uploads } from "./useUpload";
import { whenIs } from "./when";

/** The chosen cover, else the newest photo, else the newest card. */
function Face({ event: e, big }: { event: StudioEvent; big?: boolean }) {
  const photo = e.coverUrl || e.photoUrl;
  if (e.archivedAt) return <span className="s-face mute">ลบรูปแล้ว</span>;
  // Shown large, the small copy would be blurred: it only holds the place until the full photo is in.
  if (photo && big && !e.coverUrl && e.photoFullUrl) return <img key={e.photoFullUrl} className="s-face" src={e.photoFullUrl} style={{ backgroundImage: `url("${photo}")` }} alt="" />;
  if (photo) return <img className="s-face" src={photo} alt="" loading={big ? undefined : "lazy"} />;
  if (e.cardUrl) return <img className="s-face card" src={e.cardUrl} alt="" loading={big ? undefined : "lazy"} />;
  return <span className="s-face mute">{big ? "ปกอัลบั้มจะเป็นรูปแรกของงาน" : <Icon name="image" />}</span>;
}

interface Step {
  id: string;
  title: string;
  detail: string;
  /** Left out for what only a person can confirm. */
  done?: boolean;
  go?: () => void;
}

/** What is left to get ready. The system ticks what it can see for itself. */
function Checklist({ eventId, steps, onGuide }: { eventId: string; steps: Step[]; onGuide: () => void }) {
  const { tick, isDone } = useTicks(eventId);
  const left = steps.filter((s) => !isDone(s)).length;
  return (
    <section className="s-steps">
      <header>
        <h2>{left ? `อีก ${left} ข้อก็พร้อม` : "พร้อมแล้ว"}</h2>
        <button type="button" className="txt" onClick={onGuide}>
          ดูวิธีเตรียมงาน
        </button>
      </header>
      <ul>
        {steps.map((s, i) => {
          const done = isDone(s);
          return (
            <li key={s.id}>
              <button type="button" aria-pressed={s.done === undefined ? done : undefined} onClick={s.done === undefined ? () => tick(s.id) : s.go}>
                <i className={done ? "done" : undefined}>{done ? "✓" : i + 1}</i>
                <span>
                  <b>{s.title}</b>
                  <span className="mute">{s.detail}</span>
                </span>
                {s.done === undefined ? <small>{done ? "ยังไม่ได้ทำ" : "ทำแล้ว"}</small> : !done && <small aria-hidden="true">›</small>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The day's event first, then what is left to prepare, then everything else. */
export function HomePane(props: {
  events: StudioEvent[];
  /** Whether the free first event can still go to the event on screen. */
  free: Free;
  event: StudioEvent | null;
  role: Role;
  studioName: string;
  camera: CameraFolder;
  uploads: Uploads;
  total: number;
  onOpen: (id: string) => void;
  onGo: (t: Tab) => void;
  /** Opens an event of example photos to play with; the kind closest to their own when none is given. */
  onTry: (kind?: SampleKind) => void;
  onChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { events, event, notify, camera, total } = props;
  const owner = props.role === "owner";
  const [editing, setEditing] = useState<StudioEvent | "new" | null>(null);
  const [removing, setRemoving] = useState<StudioEvent | null>(null);
  const [sign, setSign] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [hand] = useState(handheld);

  // Photos taken or chosen right here lead straight to the card.
  const { uploads } = props;
  const [before] = useState(uploads.added);
  useEffect(() => {
    if (uploads.added > before && !uploads.progress) props.onGo("work");
  }, [uploads.added, uploads.progress]);

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    try {
      await job();
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy("");
    }
  };

  const others = events.filter((e) => e.id !== event?.id && (owner || !e.archivedAt));
  const listed = all ? others : others.slice(0, 5);
  const soon = event?.expiresAt && new Date(event.expiresAt).getTime() - Date.now() < 7 * 864e5;
  // Nothing to show or to lose yet: show what guests will get, and lead to the first photo.
  const empty = total === 0 && !event?.photoUrl && !event?.cardUrl && !event?.coverUrl;
  // Straight after signing up: one thing to do, and nothing else to read yet.
  const fresh = empty && event?.name === UNNAMED;
  const offer = useOffer();
  const quota = room(event, total);
  const first = event?.plan === "first";
  const undated = owner && isFree(event) && !event!.dateText;
  const mayBeFirst = owner && Boolean(props.free) && event?.plan === "trial" && !event.id.startsWith("evt-demo-");
  const had = events.find((e) => e.plan === "first");
  // Opening an event waits for a payment, so it must not be found out in front of the guests.
  const away = event ? daysUntil(event.dateText) : null;
  const near = away !== null && away >= 0 && away <= 3;
  // Nothing left to prepare: what matters now is the cards, and passing the album on.
  const ended = away !== null && away < 0 && (event?.stripCount || 0) > 0;
  const short = owner && quota && !event!.askedPlan && !mayBeFirst && ((near && !first) || quota.near || quota.over || quota.full);
  const steps: Step[] = [];
  if (event) {
    if (owner && parseEventDate(event.dateText) === null) {
      steps.push({
        id: "date",
        title: "ใส่วันที่จัดงาน",
        done: false,
        detail: event.dateText ? `อ่านวันที่ “${event.dateText}” ไม่ออก ลองพิมพ์แบบ 20 ธันวาคม 2026` : "ใช้พิมพ์บนการ์ด และนับวันเก็บอัลบั้ม",
        go: () => setEditing(event),
      });
    }
    steps.push(
      {
        id: "camera",
        title: hand ? "ถ่ายหรือเลือกรูปแรก" : "ต่อกล้องหรือมือถือ",
        done: Boolean(camera.on) || total > 0,
        detail: camera.on ? `กล้องต่ออยู่ มีแล้ว ${total} รูป` : total ? `รับรูปแล้ว ${total} รูป` : hand ? "ใช้รูปที่มีในเครื่องก็ได้" : "กดหนึ่งหรือสองครั้ง แล้วถ่ายหนึ่งรูปดู",
        go: () => props.onGo("setup"),
      },
      {
        id: "card",
        title: event.shareAll ? "รูปขึ้นอัลบั้มเอง" : "ลองทำการ์ดหนึ่งใบ",
        done: (event.stripCount || 0) > 0,
        detail: event.stripCount
          ? event.shareAll
            ? `อยู่ในอัลบั้มแล้ว ${event.stripCount} รูป`
            : `ทำแล้ว ${event.stripCount} ใบ`
          : event.shareAll
            ? "ถ่ายหนึ่งรูป รูปจะขึ้นอัลบั้มให้เอง"
            : "ถ่าย เลือกรูป แล้วกดสร้างการ์ด",
        go: () => props.onGo("work"),
      }
    );
    // On a phone the card is kept or sent from the same screen, so there is no scan to rehearse.
    if (!hand) steps.push({ id: "scan", title: "ลองสแกน QR ด้วยมือถือ", detail: "ใช้เน็ตมือถือ แล้วลองบันทึกรูปลงเครื่อง ทำแล้วแตะข้อนี้" });
    if (owner && (event.plan === "trial" || event.askedPlan)) {
      steps.push({
        id: "plan",
        title: event.askedPlan ? "ส่งคำขอเปิดงานจริงแล้ว" : "ขอเปิดงานจริง ฿390",
        done: false,
        detail: event.askedPlan ? "เราจะติดต่อกลับเรื่องการจ่ายเงิน" : "รับรูปไม่จำกัด การ์ดไม่มีคำว่า “ตัวอย่าง” ส่งคำขอก่อน จ่ายทีหลัง",
        go: () => props.onGo("plans"),
      });
    }
  }

  const albumLink = `${window.location.origin}/album/${event?.id}`;
  const words = event?.name.trim().split(/\s+/) || [];
  // "งานแต่ง มิ้นท์ & ต้น": the kind of event on its own line, the names underlined.
  const lead = words.length > 1 ? words[0] : "";

  // Beside the checklist while this is the only event; below the other events once there are some.
  const forGuests = event && (
    <section className="s-for">
      <h2>{ended ? "ส่งต่อหลังจบงาน" : "สำหรับงานที่มีแขก"}</h2>
      <div className="s-tiles">
        {!ended && <button type="button" onClick={() => setSign(true)}>
          <i>
            <Icon name="qr" />
          </i>
          <span>
            <b>ป้าย QR ทั้งงาน</b>
            <span className="mute">วางที่โต๊ะหน้างาน</span>
          </span>
        </button>}
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard.writeText(albumLink).then(
              () => notify("คัดลอกลิงก์อัลบั้มแล้ว"),
              () => notify(albumLink)
            )
          }
        >
          <i>
            <Icon name="sent" />
          </i>
          <span>
            <b>คัดลอกลิงก์อัลบั้ม</b>
            <span className="mute">{ended ? "ส่งครั้งเดียว ทุกคนเปิดดูได้" : "ส่งให้เจ้าของงานหลังจบงาน"}</span>
          </span>
        </button>
        {owner && !ended && (
          <button type="button" onClick={() => setInviting(true)}>
            <i>
              <Icon name="team" />
            </i>
            <span>
              <b>เชิญผู้ช่วย</b>
              <span className="mute">เข้าด้วยลิงก์และ PIN</span>
            </span>
          </button>
        )}
      </div>
      {(hand || ended) && (
        <a className="txt" href={albumLink} target="_blank" rel="noreferrer">
          เปิดดูอัลบั้มแบบที่แขกเห็น
        </a>
      )}
      {owner && !others.length && (
        <button type="button" className="s-pill" onClick={() => setEditing("new")}>
          <Icon name="plus" />
          สร้างงานอื่น
        </button>
      )}
    </section>
  );

  return (
    <main className="s-home">
      {event ? (
        <section className="s-hero">
          <div>
            <h1>
              {fresh ? "เริ่มจาก" : lead && <>{lead} </>}
              <mark>{fresh ? "รูปแรก" : lead ? words.slice(1).join(" ") : event.name}</mark>
            </h1>
            <p className="mute">
              {fresh ? "ถ่ายหรือเลือกรูปที่ชอบ แล้วทำเป็นการ์ดได้เลย" : [whenIs(event.dateText), event.dateText].filter(Boolean).join(" · ") || "ยังไม่ได้ใส่วันที่"}
              <br />
              {fresh ? "ชื่อและวันที่ค่อยใส่ทีหลังได้" : event.shareAll ? "ทุกรูปที่ถ่ายขึ้นอัลบั้มเอง" : ended ? "ดูการ์ดทั้งหมด หรือส่งอัลบั้มให้ทุกคน" : "ทำการ์ด เก็บไว้เอง ส่งต่อ หรือให้สแกน QR"}
            </p>
            {empty && !camera.on ? (
              <div className="s-begin">
                {/* On a phone or tablet the pictures people want are mostly taken already, and its own gallery opens at once. */}
                <AddPhotos uploads={uploads} className="s-big navy">
                  {uploads.progress ? `กำลังส่งรูป ${uploads.progress.done + 1} จาก ${uploads.progress.total}` : hand ? "เลือกจากแกลเลอรี" : "เลือกรูปจากเครื่อง"}
                </AddPhotos>
                {hand ? (
                  <AddPhotos uploads={uploads} camera className="s-line">
                    ถ่ายรูป
                  </AddPhotos>
                ) : (
                  <button type="button" className="s-line" onClick={() => props.onGo("setup")}>
                    ต่อกล้องหรือมือถือ
                  </button>
                )}
                {uploads.failed.length > 0 && (
                  <p className="bad" role="alert">
                    ส่งไม่สำเร็จ {uploads.failed.length} รูป{" "}
                    <button type="button" className="txt" onClick={() => void uploads.upload(uploads.failed)}>
                      ลองใหม่
                    </button>
                  </p>
                )}
              </div>
            ) : (
              <button type="button" className="s-big navy" onClick={() => props.onGo(empty ? "setup" : ended ? "sent" : "work")}>
                {empty ? "ถ่ายรูปแรก" : ended ? `ดูการ์ด ${event.stripCount} ใบ` : "ทำการ์ด"}
              </button>
            )}
            <div className="s-links">
              {ended && (
                <button type="button" className="txt" onClick={() => props.onGo("work")}>
                  ทำการ์ดเพิ่ม
                </button>
              )}
              {owner && (
                <button type="button" className="txt" onClick={() => setEditing(event)}>
                  {fresh ? "ใส่ชื่อและวันที่งาน" : "แก้ไขงาน"}
                </button>
              )}
              {!empty && !hand && !ended && (
                <button type="button" className="txt" onClick={() => props.onGo("setup")}>
                  ต่อกล้องหรือมือถือ
                </button>
              )}
              {!empty && (
                <button type="button" className="txt" onClick={() => props.onTry()}>
                  ลองงานตัวอย่าง
                </button>
              )}
            </div>
            {undated ? (
              <div className={event.expiresAt ? "s-days on" : "s-days"}>
                <p>
                  {event.expiresAt ? (
                    <>
                      รูปและอัลบั้มจะลบเองวันที่ <b>{thaiDate(event.expiresAt)}</b> เพราะยังไม่ได้ใส่วันที่จัดงาน
                    </>
                  ) : (
                    `${first ? `งานแรกฟรี ${quota?.base} รูป ใช้กับงานจริงได้เลย` : `ทดลองฟรี ${quota?.base} รูป การ์ดมีคำว่า “ตัวอย่าง”`} เก็บรูปไว้ ${Math.max(event.retentionDays, offer.trialDays)} วันหลังใส่รูปแรก หรือหลังวันงาน`
                  )}
                </p>
                {event.expiresAt && (
                  <button type="button" className="s-pill" onClick={() => setEditing(event)}>
                    ใส่วันที่จัดงาน
                  </button>
                )}
              </div>
            ) : owner && (
              <p className={soon && !empty ? "small bad" : "small mute"}>
                {planName(event.plan)}
                {event.expiresAt && ` · อัลบั้มลบเองวันที่ ${thaiDate(event.expiresAt)}`}
              </p>
            )}
            {mayBeFirst && (
              <div className="s-days on">
                <p>
                  <b>ใช้สิทธิ์งานแรกฟรีกับงานนี้ได้</b>
                  <br />
                  ได้ {offer.firstPhotos} รูป และการ์ดไม่มีคำว่า “ตัวอย่าง”
                  {props.free === "move" && ` สิทธิ์จะย้ายมาจาก${had ? ` ${had.name}` : "งานแรก"} ย้ายได้ครั้งเดียว`}
                </p>
                <button
                  type="button"
                  className="s-pill"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void run("first", async () => {
                      await api(`/events/${event.id}/first`, "POST");
                      notify("งานนี้เป็นงานแรกฟรีแล้ว ใช้กับงานจริงได้เลย");
                      await props.onChanged();
                    })
                  }
                >
                  ใช้กับงานนี้
                </button>
              </div>
            )}
            {short && (
              <div className="s-days on" role="status">
                <p>
                  {near && !first ? (
                    <b>{away === 0 ? "งานวันนี้" : `งาน${whenIs(event.dateText)}`} ยังเป็นแบบทดลอง</b>
                  ) : (
                    <b>{quota!.left ? `รูปฟรีเหลืออีก ${quota!.left} รูป` : `ครบ ${quota!.base} รูปฟรีแล้ว`}</b>
                  )}
                  <br />
                  {first ? "" : "การ์ดมีคำว่า “ตัวอย่าง” จนกว่าจะเปิดงานจริง "}
                  {quota!.today
                    ? "วันงานรับรูปต่อได้แม้เกินจำนวนฟรี ขอเปิดงานจริงแล้วจ่ายหลังจบงานได้"
                    : `รับได้ ${quota!.base} รูป ในวันงานเราไม่หยุดรับรูป ถ้าต้องใช้มากกว่านี้ก่อนหรือหลังวันงาน ขอเปิดงานจริงไว้ได้`}
                </p>
                <button type="button" className="s-pill" onClick={() => props.onGo("plans")}>
                  ขอเปิดงานจริง
                </button>
              </div>
            )}
          </div>
          {empty ? <SampleTiles onTry={props.onTry} /> : <Face event={event} big />}
        </section>
      ) : (
        <section className="s-none">
          <h1>ยังไม่มีงาน</h1>
          <p className="mute">{owner ? "สร้างงานแรก หรือลองกับรูปตัวอย่างก่อน" : "ให้เจ้าของสตูดิโอสร้างงานก่อน"}</p>
          {owner ? (
            <>
              <button type="button" className="s-big navy" onClick={() => setEditing("new")}>
                สร้างงาน
              </button>
              <SampleTiles onTry={props.onTry} />
            </>
          ) : (
            <button type="button" className="txt" onClick={() => void props.onChanged()}>
              ตรวจอีกครั้ง
            </button>
          )}
        </section>
      )}

      <div className="s-two">
        {event && !fresh && !ended && <Checklist eventId={event.id} steps={steps} onGuide={() => props.onGo("guide")} />}
        {!others.length && !fresh && forGuests}
        {others.length > 0 && (
          <section className="s-others">
            <header>
              <h2>งานอื่น</h2>
              {owner && (
                <button type="button" className="s-pill" onClick={() => setEditing("new")}>
                  <Icon name="plus" />
                  สร้างงาน
                </button>
              )}
            </header>
            <ul>
              {listed.map((e) => (
                <li key={e.id}>
                  {/* An event whose photos are gone can still be renamed or removed. */}
                  <button type="button" onClick={() => (e.archivedAt ? setEditing(e) : props.onOpen(e.id))}>
                    <Face event={e} />
                    <span>
                      <b>{e.name}</b>
                      <span className="mute">{[e.dateText, e.stripCount ? `การ์ด ${e.stripCount} ใบ` : `${e.photoCount || 0} รูป`].filter(Boolean).join(" · ")}</span>
                    </span>
                    <small className="mute">{whenIs(e.dateText)}</small>
                  </button>
                </li>
              ))}
            </ul>
            {others.length > listed.length && (
              <button type="button" className="txt" onClick={() => setAll(true)}>
                ดูทั้งหมด {others.length} งาน
              </button>
            )}
          </section>
        )}
      </div>

      {others.length > 0 && !fresh && forGuests}

      {editing && (
        <EventForm
          event={editing === "new" ? null : editing}
          studioName={props.studioName}
          onClose={() => setEditing(null)}
          onDelete={
            editing === "new"
              ? undefined
              : () => {
                  setRemoving(editing);
                  setEditing(null);
                }
          }
          onSaved={async (id, isNew) => {
            setEditing(null);
            await props.onChanged();
            if (isNew) props.onOpen(id);
          }}
        />
      )}
      {sign && event && <EventSign event={event} onClose={() => setSign(false)} />}
      {inviting && <Invite onClose={() => setInviting(false)} />}
      {removing && (
        <Dialog title={`ลบ ${removing.name}`} onClose={() => setRemoving(null)}>
          <div className="stack">
            <p>
              รูป {removing.photoCount || 0} ใบ การ์ด {removing.stripCount || 0} ใบ และอัลบั้มจะถูกลบถาวร QR และลิงก์ที่ส่งไปแล้วจะเปิดไม่ได้ทันที
            </p>
            <button
              type="button"
              className="go"
              disabled={Boolean(busy)}
              onClick={() =>
                void run("delete", async () => {
                  await api(`/events/${removing.id}`, "DELETE");
                  setRemoving(null);
                  notify(`ลบ ${removing.name} แล้ว`);
                  await props.onChanged();
                })
              }
            >
              {busy === "delete" ? "กำลังลบ" : "ลบถาวร"}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
