import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  MAIN_STUDIO,
  SIGNED_OUT,
  isFree,
  room,
  type Free,
  useLiveList,
  type Photo,
  type Printer,
  type PrintJob,
  type Role,
  type Session,
  type Strip,
  type StudioEvent,
} from "./api";
import { AdminPane } from "./AdminPane";
import { useCameraFolder } from "./CameraFolder";
import { EventSign } from "./EventSign";
import { Header, MainMenu, type Tab } from "./Frame";
import { HomePane } from "./HomePane";
import { PlansPane } from "./PlansPane";
import { prepSteps } from "./prep";
import { PrepPane } from "./PrepPane";
import { QrScreen, type Sent } from "./QrScreen";
import { type PlanRequest } from "./RequestsPane";
import { SentPane } from "./SentPane";
import { SettingsPane, type Health } from "./SettingsPane";
import { Setup } from "./Setup";
import { SetupPane } from "./SetupPane";
import { SIGNED_IN } from "../lib/signed-in";
import { keepStyle, ownStyle, type CardStyle } from "./cardStyle";
import { sampleEvent, sampleKindOf, samplePhotos, type SampleKind } from "./Samples";
import { Dialog } from "./Dialog";
import { Door, INVITE, Join, readSaved, save, SignIn } from "./SignIn";
import "./studio.css";
import { EVENT, readTab, saveTab } from "./tab";
import { ToneFilters } from "./ToneFilters";
import { useUpload } from "./useUpload";
import { Begin } from "./Welcome";
import { WorkPane, type Look } from "./WorkPane";

export function StudioPage() {
  const [me, setMe] = useState<Session | null | undefined>(undefined);
  const [startAt, setStartAt] = useState<Tab | null>(null);
  // When the sign-in runs out mid-event, it is asked for again over the Studio rather than in its place,
  // so the camera keeps its folder and the card keeps its frame. Signing out on purpose clears it.
  const [expired, setExpired] = useState(false);
  // Goes up at every sign-in and sign-out: what was asked during an earlier one says nothing about this one.
  const visit = useRef(0);
  const [remembered, setRemembered] = useState("");
  // Not reaching the server is not the same as being signed out, so it must not ask for an email.
  const [lost, setLost] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const check = useCallback(async () => {
    setLost(false);
    for (let i = 0; ; i++) {
      try {
        const d = await api("/auth/me");
        setRemembered(d.remembered || "");
        return setMe(d.authenticated ? d : null);
      } catch {
        if (i === 2) return setLost(true);
        await new Promise((r) => window.setTimeout(r, 700 * (i + 1)));
      }
    }
  }, []);
  // The home page says "เข้า Studio" where someone is already signed in.
  useEffect(() => {
    if (me !== undefined) save(SIGNED_IN, me ? "1" : "");
  }, [me]);
  const leave = (remember: boolean) =>
    void api("/auth/logout", "POST", { remember })
      .catch(() => {})
      .finally(() => {
        visit.current++;
        setLeaving(false);
        setExpired(false);
        setStartAt(null);
        saveTab("home");
        setMe(undefined);
        void check();
      });
  useEffect(() => {
    document.title = "Phodee Studio";
    void check();
    // An answer to an older request may arrive after signing out and back in, so ask before believing it.
    let asking = false;
    const out = async () => {
      if (asking) return;
      asking = true;
      const during = visit.current;
      try {
        const d = await api("/auth/me");
        if (visit.current === during) setExpired(!d.authenticated);
      } catch {
        // No connection: the next refused request asks again.
      } finally {
        asking = false;
      }
    };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  if (me === undefined) {
    return lost ? (
      <Door>
        <div>
          <h1>
            ต่อเน็ต<mark>ไม่ได้</mark>
          </h1>
          <p className="mute">คุณยังไม่ได้ออกจากระบบ ตรวจอินเทอร์เน็ตแล้วลองใหม่</p>
        </div>
        <button className="go next" onClick={() => void check()}>
          ลองใหม่
        </button>
      </Door>
    ) : null;
  }
  const enter = (next: Session) => {
    visit.current++;
    setExpired(false);
    setMe(next);
  };
  if (!me) return <SignIn key={remembered} remembered={remembered} onDone={enter} />;
  if (me.needsSetup && me.role === "owner") {
    return (
      <Begin
        onDone={(studioName) => {
          setStartAt("home");
          setMe({ ...me, studioName: studioName || me.studioName, needsSetup: false });
        }}
      />
    );
  }
  const back = (next: Session) => {
    // Someone else's sign-in must not open onto the photos of the studio waiting behind.
    if (next.studioId !== me.studioId || next.role !== me.role) return window.location.reload();
    setExpired(false);
  };
  const invite = me.role === "staff" ? readSaved(INVITE) : "";
  return (
    <>
      <div style={{ display: expired ? "none" : "contents" }}>
        <Workspace
          role={me.role}
          main={me.studioId === MAIN_STUDIO}
          admin={me.admin === true}
          studioName={me.studioName}
          onRenamed={(studioName) => setMe({ ...me, studioName })}
          startAt={startAt}
          onSignOut={() => (me.role === "owner" && me.studioId !== MAIN_STUDIO ? setLeaving(true) : leave(false))}
          onSignedOut={() => leave(false)}
        />
      </div>
      {leaving && (
        <Dialog title="ออกจากระบบ" onClose={() => setLeaving(false)}>
          <div className="stack">
            <p>ถ้าเป็นเครื่องของคุณเอง ให้จำไว้ ครั้งหน้ากดเข้าได้เลยโดยไม่ต้องขอรหัส คนอื่นที่ใช้เครื่องนี้ก็กดเข้าได้เช่นกัน</p>
            <button type="button" className="go" onClick={() => leave(true)}>
              ออก และจำเครื่องนี้ไว้
            </button>
            <button type="button" className="go quiet" onClick={() => leave(false)}>
              ออก และลืมเครื่องนี้
            </button>
          </div>
        </Dialog>
      )}
      {expired && (invite ? <Join again invite={invite} onDone={back} /> : <SignIn again onDone={back} />)}
    </>
  );
}

function Workspace(props: {
  role: Role;
  main: boolean;
  admin: boolean;
  studioName: string;
  onRenamed: (name: string) => void;
  /** Where to begin, when it is not where this browser tab was last. */
  startAt: Tab | null;
  onSignOut: () => void;
  /** Every device was signed out, this one included. */
  onSignedOut: () => void;
}) {
  const { role, admin } = props;
  const [tab, setTab] = useState<Tab>(() => props.startAt ?? readTab());
  useEffect(() => saveTab(tab), [tab]);
  const [events, setEvents] = useState<StudioEvent[] | null>(null);
  const [free, setFree] = useState<Free>("");
  const [eventId, setEventId] = useState(() => localStorage.getItem(EVENT) || "");
  const [zone, setZone] = useState("");
  const [look, setLook] = useState<Look>({ q: "", oldest: false });
  const [find, setFind] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setFind(look.q.trim()), 300);
    return () => window.clearTimeout(t);
  }, [look.q]);
  const [printer, setPrinter] = useState<Printer>({ online: false, state: null });
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [sent, setSent] = useState<Sent | null>(null);
  const [auto, setAuto] = useState<"off" | "waiting" | "ready">("off");
  const [toast, setToast] = useState("");
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => {
    if (role === "owner") api("/health").then(setHealth).catch(() => {});
  }, [role]);

  const notify = useCallback((msg: string) => setToast(msg), []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const open = (events || []).filter((e) => !e.archivedAt);
  const event = open.find((e) => e.id === eventId) || open[0] || null;
  const query = new URLSearchParams({
    ...(zone && { folder: zone }),
    ...(find && { q: find }),
    ...(look.oldest && { sort: "old" }),
  }).toString();
  const photos = useLiveList<Photo>(
    event ? `/events/${event.id}/photos${query ? `?${query}` : ""}` : null,
    "photos"
  );
  const strips = useLiveList<Strip>(event ? `/events/${event.id}/strips` : null, "strips");

  const loadEvents = useCallback(async (quiet = false) => {
    try {
      const d = await api("/events");
      setEvents(d.events);
      setFree(d.free || "");
    } catch (err) {
      if (!quiet) notify((err as Error).message);
      setEvents((old) => old ?? []);
    }
  }, [notify]);

  const [requests, setRequests] = useState<PlanRequest[] | null>(null);
  const loadRequests = useCallback(async () => {
    if (!admin) return;
    try {
      setRequests((await api("/plan-requests")).requests);
    } catch {
      // Kept as it was; the next round tries again.
    }
  }, [admin]);
  useEffect(() => {
    void loadRequests();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void loadRequests(), 60000);
    return () => window.clearInterval(timer);
  }, [loadRequests]);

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
    void loadEvents();
    void loadPrints();
    const timer = window.setInterval(
      () => document.visibilityState === "visible" && void loadPrints(),
      8000
    );
    // Parts of the day added on another device show up here too.
    const slow = window.setInterval(
      () => document.visibilityState === "visible" && void loadEvents(true),
      30000
    );
    return () => {
      window.clearInterval(timer);
      window.clearInterval(slow);
    };
  }, [loadEvents, loadPrints]);

  // The part being viewed may be renamed or removed on another device.
  const gone = Boolean(zone && event && !event.folders.includes(zone));
  useEffect(() => {
    if (gone) setZone("");
  }, [gone]);

  const choose = (id: string) => {
    localStorage.setItem(EVENT, id);
    setEventId(id);
    setZone("");
    setLook({ q: "", oldest: false });
    setSent(null);
  };

  const camera = useCameraFolder(event ?? undefined, photos.refresh);
  const [sign, setSign] = useState(false);
  /** How the example card on screen was made. */
  const tried = useRef<CardStyle | undefined>(undefined);
  const [trying, setTrying] = useState<SampleKind | null>(null);
  const example = useMemo(() => trying && { event: sampleEvent(trying), photos: samplePhotos(trying) }, [trying]);
  const { refresh: refreshPhotos } = photos;
  const freeEvent = isFree(event);
  const afterUpload = useCallback(async () => {
    await refreshPhotos();
    if (freeEvent) await loadEvents(true);
  }, [refreshPhotos, freeEvent, loadEvents]);
  const uploads = useUpload({ event, folder: zone || event?.activeFolder || "", notify, onAdded: afterUpload });
  // The list is newer than the event's own count, but only counts everything while nothing is filtered out.
  const total = photos.loaded && !query ? photos.total : event?.photoCount || 0;

  const quota = room(event, total);

  // New photos are shared as they arrive; this sends the ones taken before the choice was made, or cut off.
  const shareId = event?.shareAll ? event.id : "";
  const waiting = Boolean(shareId) && photos.items.some((p) => !p.share);
  const { change: changePhotos } = photos;
  const { refresh: refreshStrips } = strips;
  useEffect(() => {
    if (!shareId) return;
    let gone = false;
    let timer = 0;
    const send = async () => {
      let next: string | null = null;
      let count = 0;
      try {
        do {
          const d: { shared: number; next: string | null } = await api(
            `/events/${shareId}/share${next ? `?after=${encodeURIComponent(next)}` : ""}`,
            "POST"
          );
          count += d.shared;
          next = d.next;
          if (!gone && count > 12) notify(`ส่งเข้าอัลบั้มแล้ว ${count} รูป`);
        } while (next && !gone);
        if (gone || !count) return;
        changePhotos((p) => (p.share ? p : { ...p, share: "shown" }));
        void refreshStrips();
      } catch {
        if (!gone) timer = window.setTimeout(() => void send(), 30_000);
      }
    };
    void send();
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [shareId, waiting, changePhotos, refreshStrips, notify]);

  const shareAll = async () => {
    if (!event) return;
    try {
      await api(`/events/${event.id}`, "PATCH", { shareAll: true });
      notify("เปิดแล้ว ทุกรูปที่ถ่ายจะขึ้นอัลบั้มเอง");
      await loadEvents();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  if (!events) return null;
  const owner = role === "owner";
  const attention = jobs.filter((j) => j.status === "failed" || j.status === "check").length;
  const asks = (requests || []).filter((r) => r.status === "waiting").length;
  const allowed = tab === "admin" ? admin : tab === "plans" || tab === "settings" ? owner : tab === "home" || Boolean(event);
  const view: Tab = allowed ? tab : "home";
  const go = (t: Tab) => {
    setTab(t);
    setTrying(null);
    setSent(null);
    // The first photo must show up on the setup screen whatever was being looked for before.
    if (t === "setup" || t === "home") {
      setZone("");
      setLook({ q: "", oldest: false });
    }
    // Counts and expiry dates may have moved while this screen was open.
    if (t === "admin") void loadRequests();
    if (t !== "work" && t !== "setup") void loadEvents(true);
  };

  const tryOut = (kind?: SampleKind) => {
    setSent(null);
    setTrying(kind ?? sampleKindOf(event?.kind));
  };
  // The look found while playing goes along to an event that has none of its own yet.
  const useOwn = (look?: CardStyle) => {
    if (look && event && !total && !event.stripCount) {
      const { templateId, paper, fit, tone, lab } = look;
      keepStyle(event, { ...ownStyle(event), templateId, paper, fit, tone, lab });
    }
    go(event && total ? "work" : "home");
  };

  const albumLink = `${window.location.origin}/album/${event?.id}`;
  const copyAlbum = () =>
    navigator.clipboard.writeText(albumLink).then(
      () => notify("คัดลอกลิงก์อัลบั้มแล้ว"),
      () => notify(albumLink)
    );
  const sentAlert = attention ? `ตรวจพิมพ์ ${attention}` : undefined;

  return (
    <div className={`page stu on-${sent ? "qr" : example ? "work" : view}`}>
      <Header
        current={view}
        sentAlert={sentAlert}
        trial={owner && quota ? (event!.askedPlan ? "ส่งคำขอแล้ว รอเปิดงาน" : `${event!.plan === "first" ? "งานแรกฟรี" : "ทดลองฟรี"} ${total} จาก ${quota.base} รูป`) : undefined}
        account={{
          role,
          admin,
          asks,
          studioName: props.studioName,
          alert: owner && health?.privateBucketBound === false ? "รูปไม่ส่วนตัว" : undefined,
          onSignOut: props.onSignOut,
        }}
        onGo={go}
      />
      <div className="s-view">
        {photos.offline && (
          <p className="s-offline" role="status">
            ออฟไลน์ กำลังต่อใหม่
          </p>
        )}
        {sent && (event || example) && (
          <QrScreen key={sent.uuid} auto={example ? "off" : auto} onOwn={example ? () => useOwn(tried.current) : undefined} sent={sent} opened={strips.items.some((x) => x.uuid === sent.uuid && Boolean(x.scans))} onNext={() => setSent(null)} />
        )}
        {/* The camera is held above, so a connected one stays connected while playing. */}
        {example && (
          <div style={{ display: sent ? "none" : "contents" }}>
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
              onSent={(x, look) => {
                tried.current = look;
                setSent(x);
                setToast("");
              }}
              onEventChanged={async () => {}}
              onSetup={() => {}}
              sample={{ kind: trying!, sendTo: event && !event.archivedAt ? event.id : undefined, onKind: tryOut, onOwn: useOwn }}
            />
          </div>
        )}
        {!example && view === "home" && (
          <HomePane
            key={event?.id}
            events={events}
            free={free}
            event={event}
            role={role}
            studioName={props.studioName}
            camera={camera}
            uploads={uploads}
            total={total}
            onOpen={choose}
            onGo={go}
            onTry={tryOut}
            onChanged={loadEvents}
            notify={notify}
          />
        )}
        {/* Stays mounted behind the QR, so the frame, colours and words carry over to the next guest. */}
        {!example && view === "work" && event && (
          <div style={{ display: sent ? "none" : "contents" }}>
            <WorkPane
              key={event.id}
              event={event}
              role={role}
              photos={photos}
              total={total}
              zone={zone}
              onZone={setZone}
              look={look}
              onLook={setLook}
              printer={printer}
              camera={camera}
              uploads={uploads}
              active={!sent}
              notify={notify}
              onAuto={setAuto}
              onSent={(x) => {
                setSent(x);
                setToast(""); // It would sit over the buttons of the finished card.
                void strips.refresh();
                if (x.printing) void loadPrints();
              }}
              onEventChanged={loadEvents}
              onSetup={() => go("setup")}
              onPlans={owner ? () => go("plans") : undefined}
            />
          </div>
        )}
        {!example && view === "sent" && event && (
          <SentPane
            key={event.id}
            strips={strips}
            jobs={jobs}
            printer={printer}
            onJobsChanged={loadPrints}
            onWork={() => go("work")}
            owner={owner}
            onRemoved={() => Promise.all([strips.refresh(), photos.refresh(), loadEvents(true), loadPrints()])}
            notify={notify}
            opened={event.scannedCount || 0}
          />
        )}
        {!example && view === "setup" && event && (
          <SetupPane
            key={event.id}
            event={event}
            camera={camera}
            uploads={uploads}
            newest={photos.items[0]}
            total={total}
            onWork={() => go("work")}
            onGuide={() => go("guide")}
          />
        )}
        {!example && view === "guide" && event && (
          <PrepPane
            eventId={event.id}
            eventName={event.name}
            groups={owner ? prepSteps(event, { isPrivate: health?.privateBucketBound !== false, printer: props.main ? printer : undefined, albumLink }, go, () => void copyAlbum()) : []}
          >
            <Setup
              laptop={props.main}
              live={{
                eventId: event.id,
                eventName: event.name,
                cameraOn: Boolean(camera.on),
                fromCamera: camera.sent,
                photos: total,
                cards: strips.total,
                shareAll: event.shareAll,
                onShareAll: owner ? () => void shareAll() : undefined,
                onSign: () => setSign(true),
                onCamera: () => go("setup"),
                onStudio: () => go("work"),
              }}
            />
            {sign && <EventSign event={event} onClose={() => setSign(false)} />}
          </PrepPane>
        )}
        {!example && view === "plans" && <PlansPane event={event} events={events} total={total} onChanged={loadEvents} notify={notify} />}
        {!example && view === "admin" && (
          <AdminPane
            asks={asks}
            requests={requests}
            onChanged={async () => {
              await Promise.all([loadRequests(), loadEvents(true)]);
            }}
            notify={notify}
          />
        )}
        {!example && view === "settings" && (
          <SettingsPane health={health} main={props.main} onRenamed={props.onRenamed} eventId={event?.id} onTry={() => tryOut()} onSignOut={props.onSignedOut} notify={notify} />
        )}
      </div>
      <MainMenu place="bottom" current={view} sentAlert={sentAlert} onGo={go} />
      <ToneFilters />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
