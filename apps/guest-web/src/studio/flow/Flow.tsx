import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AdminPane } from "../AdminPane";
import { api, MAIN_STUDIO, room, useLiveList, type Duty, type Photo, type Printer, type PrintJob, type Session, type Strip, type StudioEvent } from "../api";
import { handheld } from "../AddPhotos";
import { useCameraFolder } from "../CameraFolder";
import { keepStyle, ownStyle, type CardStyle } from "../cardStyle";
import { EventForm } from "../EventForm";
import { EventSign } from "../EventSign";
import { PlansPane } from "../PlansPane";
import { QrScreen, type Sent } from "../QrScreen";
import type { PlanRequest } from "../RequestsPane";
import { sampleEvent, samplePhotos, type SampleKind } from "../Samples";
import { SentPane } from "../SentPane";
import { SettingsPane, type Health } from "../SettingsPane";
import { EVENT } from "../tab";
import { ToneFilters } from "../ToneFilters";
import { useUpload } from "../useUpload";
import { useFaces } from "../useFaces";
import { WorkPane } from "../WorkPane";
import { Booth, SOURCE_QUERY, sourceCount, sourcesOf, type Source } from "./Booth";
import { Connect, FirstShot } from "./Connect";
import { Deliver } from "./Deliver";
import { EventPage } from "./EventPage";
import { Help } from "./Help";
import { HomePage } from "./HomePage";
import { useStudioLook, type Accent, type Ground } from "./look";
import { InviteBox, Overview } from "./Overview";
import { CameraIcon, Chevron, Letter, Sheet } from "./parts";
import { Practice } from "./Practice";
import { Roam, type State } from "./Roam";
import { SetupPage } from "./SetupPage";
import { Wall } from "./Wall";
import { count, isLegacy, pushOut, useWork } from "./work";
import { DUTY, dutiesOf, num } from "./words";
import "./flow.css";
import "./extra.css";

/** The address after "#": which screen of which event. The browser's own back button works, and a reload stays put. */
export interface Route {
  page: string;
  id: string;
}
export function readRoute(hash: string): Route {
  const [a, b, c] = hash.replace(/^#\/?/, "").split("/");
  if (a === "e" && b) return { page: c || "team", id: b };
  if (a === "try") return { page: "try", id: b || "wedding" };
  return { page: ["new", "plans", "admin", "settings", "studio", "cards"].includes(a) ? a : "home", id: "" };
}
const useRoute = () => {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return useMemo(() => readRoute(hash), [hash]);
};
export const go = (path: string) => {
  window.location.hash = path;
};

const BUTTONS: [Accent, string, string, string][] = [
  ["blue", "น้ำเงิน", "#1B669E", "#0C4369"],
  ["", "เหลือง", "#FFD54A", "#FFD54A"],
  ["green", "เขียว", "#23775A", "#1D674D"],
  ["wine", "แดงไวน์", "#A03A54", "#8A2F47"],
];

const into = (d: Duty) => (d === "roam" ? DUTY[d].name : ` ${DUTY[d].name} `);

/** Above everything, open dialogs too: a message under the photo editor would never be seen. */
function Toast({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el?.showPopover || !el.hidePopover) return;
    // Shown again each time, so it lands on top of whatever opened last.
    el.hidePopover();
    if (text) el.showPopover();
  }, [text]);
  return <div ref={ref} className="tst0" role="status" {...({ popover: "manual" } as object)}>{text}</div>;
}

export function Flow(props: { me: Session; onMe: (part: Partial<Session>) => void; onSignOut: () => void; onSignedOut: () => void }) {
  const { me } = props;
  const member = me.member || null;
  const owner = me.role === "owner";
  const admin = me.admin === true;
  const [look, setLook] = useStudioLook();
  const asked = useRoute();
  // A team photographer has one event and one duty, whatever the address says.
  const route: Route = member ? { id: member.eventId, page: member.duty === "booth" && asked.page === "cards" ? "cards" : member.duty } : asked.page === "cards" && !asked.id ? { page: "home", id: "" } : asked;

  const [events, setEvents] = useState<StudioEvent[] | null>(null);
  const [toast, setToast] = useState("");
  const [menu, setMenu] = useState(false);
  const [box, setBox] = useState<"" | "look" | "help" | "camera" | "sign" | "more">("");
  const [inviting, setInviting] = useState<Duty | null>(null);
  const notify = useCallback((m: string) => setToast(m), []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadEvents = useCallback(async (quiet = false) => {
    try {
      setEvents((await api("/events")).events);
    } catch (err) {
      if (!quiet) notify((err as Error).message);
      setEvents((old) => old ?? []);
    }
  }, [notify]);
  useEffect(() => {
    void loadEvents();
    const t = window.setInterval(() => document.visibilityState === "visible" && void loadEvents(true), 30_000);
    return () => window.clearInterval(t);
  }, [loadEvents]);

  // The event being worked on stays in hand on the other screens too, so a connected camera is not let go.
  const [last, setLast] = useState(() => localStorage.getItem(EVENT) || "");
  const eventId = route.id && route.page !== "try" ? route.id : last;
  useEffect(() => {
    if (!route.id || route.page === "try") return;
    localStorage.setItem(EVENT, route.id);
    setLast(route.id);
  }, [route.id, route.page]);
  const event = (events || []).find((e) => e.id === eventId && !e.archivedAt) || null;
  const inEvent = Boolean(route.id) && route.page !== "try";
  const page = inEvent && event ? route.page : inEvent ? "gone" : route.page;
  const duties = event ? dutiesOf(event) : [];
  const legacy = event ? isLegacy(event) : false;
  const duty = (["backdrop", "roam", "booth"] as const).find((d) => d === page) || (page === "cards" ? "booth" : null);

  /** Everything this person's camera takes goes to one duty at a time. */
  const camKey = `phodee_cam_duty_${event?.id}`;
  const [camAt, setCamAt] = useState<Record<string, Duty>>({});
  const stored = event ? camAt[event.id] || (localStorage.getItem(camKey) as Duty | null) : null;
  const camDuty: Duty = member ? member.duty : stored && duties.includes(stored) ? stored : duties[0] || "backdrop";
  const aim = (d: Duty, say = true) => {
    if (!event) return;
    localStorage.setItem(camKey, d);
    setCamAt((o) => ({ ...o, [event.id]: d }));
    if (say) notify(`รูปต่อจากนี้เข้า${into(d)}`.trim());
  };

  const { work, refresh: refreshWork } = useWork(inEvent || member ? event?.id : undefined);
  const [by, setBy] = useState<string | null>(null);
  const [state, setState] = useState<State>("wait");
  const [source, setSource] = useState<Source>("new");
  /** Which duty's connect screen is open on purpose, and which were passed over. */
  const [linking, setLinking] = useState<Duty | "">("");
  const [passed, setPassed] = useState<string[]>([]);
  useEffect(() => {
    setBy(null);
    setLinking("");
    setMenu(false);
    window.scrollTo(0, 0);
  }, [event?.id, page]);
  const chosen = useRef("");
  useEffect(() => {
    // Opening the booth with nothing new shot: begins where there are photos. Automatic cards need the new ones.
    if (page !== "booth" || !event || !work || chosen.current === event.id) return;
    chosen.current = event.id;
    const auto = localStorage.getItem(`189_auto_${event.id}`);
    const l = sourcesOf(event, Boolean(member));
    setSource(auto ? "new" : l.find((s) => sourceCount(work, s, event) > 0) || "new");
  }, [page, event?.id, work]);

  const query = !event
    ? null
    : legacy
      ? duty && page !== "cards" ? "" : null
      : page === "backdrop"
        ? "duty=backdrop"
        : page === "roam"
          ? `duty=roam&state=${state}`
          : page === "booth"
            ? SOURCE_QUERY[source]
            : null;
  const full = query === null ? null : [query, by !== null && page !== "booth" ? `by=${encodeURIComponent(by)}` : ""].filter(Boolean).join("&");
  const photos = useLiveList<Photo>(event && full !== null ? `/events/${event.id}/photos${full ? `?${full}` : ""}` : null, "photos");
  const strips = useLiveList<Strip>(event && duty === "booth" ? `/events/${event.id}/strips?made=1` : null, "strips");
  const { refresh: refreshPhotos } = photos;
  const changed = useCallback(async () => {
    await Promise.all([refreshPhotos(), refreshWork()]);
  }, [refreshPhotos, refreshWork]);

  const camera = useCameraFolder(event ?? undefined, changed, legacy ? "" : camDuty);
  const uploads = useUpload({ event, folder: "", duty: legacy ? "" : duty || camDuty, notify, onAdded: changed });
  const faces = useFaces(event);
  // The free limit is counted by the event's own number.
  useEffect(() => {
    if (camera.sent || uploads.added) void loadEvents(true);
  }, [Math.floor(camera.sent / 10), Math.floor(uploads.added / 10), uploads.q.state === "done"]);
  useEffect(() => {
    if (camera.sent === 1) notify("รูปแรกเข้าแล้ว พร้อมถ่าย");
  }, [camera.sent === 1]);

  // Photos meant for guests whose copy did not get through are sent again from here.
  const late = photos.items.some((p) => !p.share && (legacy || p.duty === "" ? event?.shareAll : p.state === "out"));
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!late || !event) return;
    const t = window.setTimeout(() => {
      void pushOut(event.id)
        .then((n) => (n ? changed() : undefined), () => {})
        .finally(() => setRound((x) => x + 1));
    }, round ? 20_000 : 1500);
    return () => window.clearTimeout(t);
  }, [late, event?.id, round]);

  const [printer, setPrinter] = useState<Printer>({ online: false, state: null });
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const loadPrints = useCallback(async () => {
    try {
      const [p, q] = await Promise.all([api("/bridge/status"), api("/print-queue")]);
      setPrinter(p);
      setJobs(q.jobs);
    } catch {
      setPrinter((p) => ({ ...p, online: false }));
    }
  }, []);
  useEffect(() => {
    if (duty !== "booth") return;
    void loadPrints();
    const t = window.setInterval(() => document.visibilityState === "visible" && void loadPrints(), 8000);
    return () => window.clearInterval(t);
  }, [duty === "booth", loadPrints]);

  const [requests, setRequests] = useState<PlanRequest[] | null>(null);
  const loadRequests = useCallback(async () => {
    if (!admin) return;
    try {
      setRequests((await api("/plan-requests")).requests);
    } catch {}
  }, [admin]);
  useEffect(() => {
    void loadRequests();
    const t = window.setInterval(() => document.visibilityState === "visible" && void loadRequests(), 60_000);
    return () => window.clearInterval(t);
  }, [loadRequests]);
  const asks = (requests || []).filter((r) => r.status === "waiting").length;
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => {
    if (owner) api("/health").then(setHealth).catch(() => {});
  }, [owner]);

  const [sent, setSent] = useState<Sent | null>(null);
  const [auto, setAuto] = useState<"off" | "waiting" | "ready">("off");
  useEffect(() => setSent(null), [page, event?.id]);
  const tried = useRef<CardStyle | undefined>(undefined);
  const kind = route.id as SampleKind;
  const example = useMemo(() => {
    if (route.page !== "try") return null;
    try {
      return { event: sampleEvent(kind), photos: samplePhotos(kind) };
    } catch {
      return null;
    }
  }, [route.page, kind]);

  if (!events) return <div className="flv" data-bg={look.bg} data-btn={look.btn} />;

  const mine = me.studioName || "คุณ";
  const quota = room(event, event?.photoCount || 0);
  const cards = strips.loaded ? strips.total : event?.stripCount || 0;
  const cameraOn = Boolean(camera.on);
  const away = Boolean(!member && cameraOn && duty && camDuty !== duty);
  const inDuty = duty && event ? (legacy ? event.photoCount || photos.total : count(work, { duty })) : 0;
  const passKey = `${event?.id}|${duty}`;
  // Candid photos may come from a memory card later, so that page never insists on a camera.
  const need =
    Boolean(duty && event && page !== "cards") &&
    (linking === duty || (duty !== "roam" && !cameraOn && !camera.opening && !camera.cutOff && !passed.includes(passKey) && (legacy ? photos.loaded && !photos.total : Boolean(work)) && !inDuty && !(duty === "booth" && !legacy && sourcesOf(event!, Boolean(member)).some((s) => sourceCount(work, s, event!) > 0))));
  const testing = cameraOn && !away && camera.sent === 0 && !inDuty && duty && page !== "cards" && !passed.includes(passKey);
  const turnHere = away && duty && (
    <div className="mt">
      <p>รูปจากกล้องของคุณเข้า{into(camDuty)}อยู่</p>
      <button type="button" className="pill" onClick={() => aim(duty)}>ให้รูปเข้า{into(duty)}แทน</button>
    </div>
  );
  const to = (p: string) => go(event ? `e/${event.id}/${p}` : "home");
  const open = (e: StudioEvent) => {
    if (e.archivedAt) return notify("งานนี้ครบกำหนดเก็บแล้ว รูปถูกลบไปแล้ว");
    go(`e/${e.id}/team`);
  };
  const link = (d: Duty) => {
    if (!member && !cameraOn) aim(d, false);
    setBox("");
    setLinking(d);
  };
  /** A folder chosen on the connect page also says where its photos go. Closing the folder window leaves the page as it was. */
  const joined = async (how: () => Promise<boolean>) => {
    if (!duty || !(await how())) return false;
    aim(duty, false);
    setLinking("");
    // Newly connected: one test shot first, also for someone who passed this page over before.
    setPassed((l) => l.filter((k) => k !== passKey));
    return true;
  };
  const press = (path: string) => {
    setMenu(false);
    go(path);
  };

  const old = (cls: string, body: ReactNode) => <div className={`stu emb page on-${cls}`}><div className="s-view">{body}</div></div>;
  const tabs: [string, string][] = event && !member ? [["team", "ภาพรวม"], ...duties.map((d) => [d, DUTY[d].name] as [string, string]), ...(owner ? [["deliver", "ส่งงาน"] as [string, string]] : [])] : [];
  const current = page === "cards" ? "booth" : page === "practice" || page === "edit" ? "team" : page;
  const head = (
    <>
      <header className="top">
        {member ? (
          <span className="logo"><img src="/icon.svg" alt="" />Phodee</span>
        ) : (
          <button type="button" className="logo" aria-label="Phodee ไปหน้างานทั้งหมด" onClick={() => press("home")}><img src="/icon.svg" alt="" />Phodee</button>
        )}
        <span className="sp" />
        <button type="button" className="pill hb" onClick={() => setBox("help")}><i aria-hidden="true">?</i><span>ช่วยเหลือ</span></button>
        <div className="mbox" onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
          <button type="button" className="me" aria-expanded={menu} aria-label={`เมนูของ ${member?.name || me.studioName || "Studio"}${asks ? ` มีคำขอรอ ${asks}` : ""}`} onClick={() => setMenu(!menu)}>
            <span className="ava">{!member && me.logoUrl ? <img src={me.logoUrl} alt="" /> : <Letter name={member?.name || me.studioName || "P"} />}</span>
            <span className="nm">
              {member ? member.name : owner ? me.studioName || "Studio ของฉัน" : "ผู้ช่วย"}
              {(member || !owner) && me.studioName && <small>ทีมของ {me.studioName}</small>}
            </span>
            {asks > 0 && <em className="ct wait">{asks}</em>}
            <Chevron />
          </button>
          {menu && (
            <>
              <button type="button" className="mnx" tabIndex={-1} aria-label="ปิดเมนู" onClick={() => setMenu(false)} />
              <div className="mn">
                {owner && <button type="button" onClick={() => press("studio")}>ข้อมูล Studio</button>}
                <button type="button" onClick={() => (setMenu(false), setBox("look"))}>สีพื้นหลังและปุ่ม</button>
                {owner && <button type="button" onClick={() => press("settings")}>ทีมงานและเครื่องที่เข้าอยู่</button>}
                {owner && <button type="button" onClick={() => press("plans")}>แพ็กเกจ</button>}
                {admin && <button type="button" onClick={() => press("admin")}>ผู้ดูแล Phodee {asks > 0 && <em className="ct wait">{asks}</em>}</button>}
                <hr />
                <button type="button" onClick={() => (setMenu(false), window.open("/manual", "_blank", "noopener"))}>คู่มือ</button>
                {!member && <button type="button" onClick={() => (setMenu(false), window.open("/", "_blank", "noopener"))}>ไปเว็บ Phodee</button>}
                <button type="button" onClick={() => (setMenu(false), props.onSignOut())}>{member ? "ออกจากงานนี้" : "ออกจากระบบ"}</button>
              </div>
            </>
          )}
        </div>
      </header>
      {(example || ["plans", "admin", "settings"].includes(page)) && (
        <div className="top in sub only">
          <button type="button" className="back" onClick={() => go("home")}>← งานทั้งหมด</button>
        </div>
      )}
      {event && inEvent && page !== "edit" && (
        <div className="top in sub">
          <div className="tt">
            {!member && <button type="button" className="back" onClick={() => go("home")}>← งานทั้งหมด</button>}
            <span className="nm">{event.name}</span>
          </div>
          <span className="sp" />
          {duty && page !== "cards" && !need && !(handheld() && !cameraOn && duty !== "backdrop") && (
            <button type="button" className={`pill cam${cameraOn ? " on" : ""}${away ? " aw" : ""}`} onClick={() => (cameraOn || camera.cutOff ? setBox("camera") : link(duty))}>
              <CameraIcon />
              {camera.opening ? "กำลังต่อ" : cameraOn ? duties.length > 1 && !member ? <span>กล้องต่ออยู่<small>เข้า{into(camDuty)}</small></span> : "กล้องต่ออยู่" : camera.cutOff ? "กล้องหลุด" : "ต่อกล้อง"}
            </button>
          )}
          {page === "booth" && !need && !testing && cards > 0 && <button type="button" className="lnk dn" onClick={() => (member ? go("cards") : to("cards"))}>ทำแล้ว {num(cards)} ใบ</button>}
          <nav className="tabs" aria-label="เมนูของงานนี้">
            {member ? (
              <button type="button" aria-current="page">{DUTY[member.duty].name}</button>
            ) : (
              tabs.map(([k, n]) => <button key={k} type="button" aria-current={k === current ? "page" : undefined} onClick={() => to(k)}>{n}</button>)
            )}
          </nav>
        </div>
      )}
    </>
  );

  // Said on the photo pages, where the person is looking while shooting.
  const notice =
    duty && event && !need && page !== "cards" ? (
      camera.cutOff ? (
        <div className="ntc wn" role="status">
          <p><b>กล้องหลุด</b> ถ่ายต่อได้เลย ต่อใหม่แล้วรูปที่ค้างจะขึ้นเอง</p>
          <button type="button" className="go" onClick={() => void camera.resume()}>{camera.opening ? "กำลังต่อ" : "ต่อกล้องอีกครั้ง"}</button>
        </div>
      ) : page !== "booth" && quota && !event.askedPlan && (quota.near || quota.over || quota.full) ? (
        <div className="ntc" role="status">
          <p>
            <b>{quota.full ? `ครบ ${num(quota.base)} รูปฟรีแล้ว` : quota.over ? `เกิน ${num(quota.base)} รูปฟรีแล้ว ถ่ายต่อได้เลย` : `รูปฟรีเหลืออีก ${num(quota.left)} รูป`}</b>{" "}
            {quota.full ? "รูปใหม่ยังไม่เข้า รูปในกล้องยังอยู่ครบ" : quota.today ? "วันงานเราไม่หยุดรับรูป" : ""}
          </p>
          {owner && <button type="button" className="pill" onClick={() => go("plans")}>ขอเปิดงานจริง</button>}
        </div>
      ) : null
    ) : null;

  let body: ReactNode = null;
  if (route.page === "studio" && owner) {
    return (
      <div className="flv" data-bg={look.bg} data-btn={look.btn}>
        <div className="fl">
          <SetupPage
            edit
            logoUrl={me.logoUrl}
            onBack={() => window.history.back()}
            onDone={(studioName, logoUrl) => {
              props.onMe({ studioName, logoUrl });
              notify("บันทึกแล้ว");
              go("home");
            }}
          />
        </div>
      </div>
    );
  }
  if (example) {
    const own = (style?: CardStyle) => {
      if (style && event && !event.photoCount && !event.stripCount) {
        const { templateId, paper, fit, tone, lab, fine } = style;
        keepStyle(event, { ...ownStyle(event), templateId, paper, fit, tone, lab, fine });
      }
      go(event && duties.includes("booth") ? `e/${event.id}/booth` : owner && !events.length ? "new" : "home");
    };
    body = (
      <>
        {sent && old("qr", <QrScreen key={sent.uuid} auto="off" onOwn={() => own(tried.current)} sent={sent} opened={false} onNext={() => setSent(null)} />)}
        <div style={{ display: sent ? "none" : "contents" }}>
          {old(
            "work",
            <WorkPane
              key={example.event.id}
              event={example.event}
              role="staff"
              photos={example.photos}
              total={0}
              zone=""
              onZone={() => {}}
              look={{ q: "", oldest: false }}
              onLook={() => {}}
              printer={{ online: false, state: null }}
              camera={camera}
              uploads={uploads}
              active={!sent}
              notify={notify}
              onAuto={() => {}}
              onSent={(x, style) => {
                tried.current = style;
                setSent(x);
                setToast("");
              }}
              onEventChanged={async () => {}}
              onSetup={() => {}}
              sample={{ kind, owner, sendTo: event && !member ? event.id : undefined, onKind: (k) => go(`try/${k}`), onOwn: own }}
            />
          )}
        </div>
      </>
    );
  } else if (page === "gone") {
    body = (
      <main className="cn">
        <h1>เปิดงานนี้ไม่ได้</h1>
        <p className="mute">งานอาจถูกลบ หรือครบกำหนดเก็บรูปแล้ว</p>
        {!member && <button type="button" className="go jsl" onClick={() => go("home")}>งานทั้งหมด</button>}
      </main>
    );
  } else if (page === "new" && owner) {
    body = (
      <EventPage
        event={null}
        busyDuties={[]}
        onBack={() => go("home")}
        onMore={() => {}}
        onDeleted={async () => {}}
        onSaved={async (e) => {
          await loadEvents();
          notify("สร้างงานแล้ว");
          go(`e/${e.id}/team`);
        }}
        notify={notify}
      />
    );
  } else if (page === "plans" && owner) {
    body = old("plans", <PlansPane event={event} events={events} total={event?.photoCount || 0} onChanged={loadEvents} notify={notify} />);
  } else if (page === "admin" && admin) {
    body = old("admin", <AdminPane asks={asks} requests={requests} onChanged={async () => void (await Promise.all([loadRequests(), loadEvents(true)]))} notify={notify} />);
  } else if (page === "settings" && owner) {
    body = old("settings", <SettingsPane health={health} main={me.studioId === MAIN_STUDIO} onRenamed={(studioName) => props.onMe({ studioName })} eventId={event?.id} onTry={() => go("try/wedding")} onSignOut={props.onSignedOut} notify={notify} />);
  } else if (event && inEvent) {
    if (page === "edit" && owner) {
      body = (
        <EventPage
          key={event.id}
          event={event}
          busyDuties={legacy ? (event.photoCount ? duties : []) : duties.filter((d) => count(work, { duty: d }) > 0)}
          onBack={() => to("team")}
          onMore={() => setBox("more")}
          onDeleted={async () => {
            camera.stop();
            await loadEvents();
            notify("ลบงานแล้ว");
            go("home");
          }}
          onSaved={async () => {
            await loadEvents();
            notify("บันทึกแล้ว");
            to("team");
          }}
          notify={notify}
        />
      );
    } else if (duty && need) {
      body = (
        <Connect
          key={duty}
          event={event}
          duty={duty}
          camera={
            { ...camera, pick: () => joined(camera.pick), resume: () => joined(camera.resume) }
          }
          uploads={{ ...uploads, fromInput: (e) => (setLinking(""), setPassed((l) => [...l, passKey]), uploads.fromInput(e)) }}
          member={Boolean(member)}
          onCancel={linking ? () => setLinking("") : undefined}
          onSkip={linking ? undefined : () => setPassed((l) => [...l, passKey])}
          onInvite={owner && !legacy && !linking ? () => setInviting(duty) : undefined}
          onHelp={() => setBox("help")}
        />
      );
    } else if (testing) {
      body = <FirstShot camera={camera} onGuide={() => setLinking(duty as Duty)} onSkip={() => setPassed((l) => [...l, passKey])} onHelp={() => setBox("help")} />;
    } else if (page === "backdrop" && duties.includes("backdrop")) {
      body = <Wall event={event} photos={photos} work={work} mine={mine} by={by} onBy={setBy} camera={camera} uploads={uploads} owner={owner} away={turnHere} onChanged={changed} onEventChanged={loadEvents} notify={notify} />;
    } else if (page === "roam" && duties.includes("roam")) {
      body = <Roam event={event} photos={photos} work={work} mine={mine} by={by} onBy={setBy} state={state} onState={setState} camera={camera} uploads={uploads} owner={owner} onChanged={changed} onEventChanged={loadEvents} notify={notify} />;
    } else if (page === "booth" || page === "cards") {
      body = (
        <>
          {page === "cards" &&
            old(
              "sent",
              <>
                <button type="button" className="s-plain bkc" onClick={() => (member ? go("") : to("booth"))}>← กลับไปทำการ์ด</button>
                <SentPane
                  key={event.id}
                  strips={strips}
                  jobs={jobs}
                  printer={printer}
                  onJobsChanged={loadPrints}
                  onWork={() => (member ? go("") : to("booth"))}
                  owner={owner}
                  onRemoved={() => Promise.all([strips.refresh(), loadEvents(true), loadPrints()])}
                  notify={notify}
                  opened={0}
                />
              </>
            )}
          {page === "booth" && sent && old("qr", <QrScreen key={sent.uuid} auto={auto} sent={sent} opened={strips.items.some((x) => x.uuid === sent.uuid && Boolean(x.scans))} onNext={() => setSent(null)} />)}
          {page === "booth" && (
            <div style={{ display: sent ? "none" : "contents" }}>
              {old(
                "work",
                <Booth
                  event={event}
                  role={me.role}
                  member={Boolean(member)}
                  photos={photos}
                  work={work}
                  source={source}
                  onSource={setSource}
                  printer={printer}
                  camera={camera}
                  uploads={uploads}
                  active={!sent}
                  away={turnHere}
                  onAuto={setAuto}
                  onSent={(x) => {
                    setSent(x);
                    setToast(""); // It would sit over the buttons of the finished card.
                    void strips.refresh();
                    if (x.printing) void loadPrints();
                  }}
                  onEventChanged={loadEvents}
                  go={(p) => (member ? go(p) : to(p))}
                  onConnect={() => link("booth")}
                  onPlans={owner ? () => go("plans") : undefined}
                  notify={notify}
                />
              )}
            </div>
          )}
        </>
      );
    } else if (page === "practice" && owner) {
      body = <Practice event={event} work={work} first={duties[0]} go={to} onHelp={() => setBox("help")} onChanged={refreshWork} notify={notify} />;
    } else if (page === "deliver" && owner) {
      body = <Deliver event={event} work={work} studioName={me.studioName} go={to} onPlans={() => go("plans")} onChanged={loadEvents} notify={notify} />;
    } else {
      body = (
        <Overview
          faces={faces}
          key={event.id}
          event={event}
          work={work}
          cards={event.stripCount || 0}
          owner={owner}
          cameraOn={cameraOn ? camDuty : ""}
          go={to}
          onEdit={() => to("edit")}
          onSign={() => setBox("sign")}
          onPlans={() => go("plans")}
          onChanged={async () => void (await Promise.all([loadEvents(true), refreshWork()]))}
          notify={notify}
        />
      );
    }
  } else {
    body = <HomePage events={events} owner={owner} onOpen={open} onNew={() => go("new")} onTry={(k) => go(`try/${k}`)} />;
  }
  const older = Boolean(example) || page === "plans" || page === "admin" || page === "settings" || ((page === "booth" || page === "cards") && !need && !testing);
  const team = work?.people.filter((p) => !p.left && (!duty || p.duty === duty)) || [];

  return (
    <div className={`flv${older ? " old" : ""}`} data-bg={look.bg} data-btn={look.btn} data-page={page}>
      <div className="fl">
        {head}
        {notice}
        {!older && body}
      </div>
      {older && body}
      <div className="fl flb">
        <Toast text={toast} />
        {box === "help" && <Help eventName={inEvent ? event?.name : undefined} onClose={() => setBox("")} />}
        {box === "look" && (
          <Sheet label="สีพื้นหลังและปุ่ม" onClose={() => setBox("")}>
            <div className="stack" style={{ gap: 18 }}>
              <h2>สีพื้นหลังและปุ่ม</h2>
              <div>
                <h3 style={{ marginBottom: 8 }}>พื้นหลัง</h3>
                <div className="bgs">
                  {(
                    [
                      ["light", "สีขาว", "#F3F5F8", "#53626F"],
                      ["dark", "สีเข้ม", "#0B1118", "#9FADBB"],
                    ] as [Ground, string, string, string][]
                  ).map(([k, n, b, c]) => (
                    <button key={k} type="button" aria-pressed={look.bg === k} onClick={() => setLook({ ...look, bg: k })}><i style={{ background: b, color: c }} /><span>{n}</span></button>
                  ))}
                </div>
              </div>
              <div>
                <h3 style={{ marginBottom: 8 }}>สีปุ่ม</h3>
                <div className="cols">
                  {BUTTONS.map(([k, n, a, b]) => (
                    <button key={k} type="button" aria-pressed={look.btn === k} onClick={() => setLook({ ...look, btn: k })}><i style={{ background: look.bg === "light" ? b : a }} />{n}</button>
                  ))}
                </div>
              </div>
              <p className="mute sm">เปลี่ยนเฉพาะใน Studio หน้าที่แขกเห็นเหมือนเดิม</p>
              <button type="button" className="go wide" onClick={() => setBox("")}>เสร็จแล้ว</button>
            </div>
          </Sheet>
        )}
        {box === "camera" && event && (
          <Sheet label="กล้อง" onClose={() => setBox("")}>
            <div className="stack">
              <h2>กล้องของคุณ</h2>
              <div className="cr">
                <div>
                  <b className={`dot ${cameraOn ? "" : "off"}`}>{cameraOn ? `โฟลเดอร์ ${camera.on!.name}` : camera.cutOff ? "กล้องหลุด" : "ยังไม่ต่อกล้อง"}</b>
                  <p className="mute sm">{camera.trouble || (cameraOn ? `ส่งแล้ว ${num(camera.sent)} รูปตั้งแต่เปิดหน้านี้` : "")}</p>
                </div>
                {cameraOn && <button type="button" className="pill" onClick={() => (camera.stop(), setBox(""), notify("เลิกต่อกล้องแล้ว"), duty && duty !== "roam" && setLinking(duty))}>เลิกต่อ</button>}
              </div>
              {cameraOn && !member && duties.length > 1 && (
                <div className="to">
                  <h3>รูปที่คุณถ่ายเข้าส่วนไหน</h3>
                  <div className="seg" role="group" aria-label="รูปที่คุณถ่ายเข้าส่วนไหน">
                    {duties.map((d) => <button key={d} type="button" aria-pressed={camDuty === d} onClick={() => aim(d)}>{DUTY[d].name}</button>)}
                  </div>
                </div>
              )}
              {!member && team.length > 0 && <p className="mute sm">ช่างในทีมที่นี่: {team.map((p) => p.name).join(", ")}</p>}
              {camera.cutOff && !cameraOn && <button type="button" className="go wide" onClick={() => (void camera.resume(), setBox(""))}>ต่อกล้องอีกครั้ง</button>}
              <button type="button" className="pill wide" onClick={() => link(duty || camDuty)}>เปิดหน้าต่อกล้อง</button>
              {owner && !legacy && <button type="button" className="pill wide" onClick={() => (setBox(""), setInviting(duty || camDuty))}>เชิญช่างเพิ่ม</button>}
              <button type="button" className="pill wide" onClick={() => setBox("")}>ปิด</button>
            </div>
          </Sheet>
        )}
        {inviting && event && <InviteBox event={event} duty={inviting} onClose={() => setInviting(null)} notify={notify} />}
      </div>
      {event && (box === "sign" || box === "more") && (
        <div className="stu emb0">
          {box === "sign" && <EventSign event={event} onClose={() => setBox("")} />}
          {box === "more" && (
            <EventForm
              event={event}
              studioName={me.studioName}
              cardsOnly
              onClose={() => setBox("")}
              onSaved={async () => {
                setBox("");
                await loadEvents();
                notify("บันทึกแล้ว");
              }}
            />
          )}
        </div>
      )}
      <ToneFilters />
    </div>
  );
}
