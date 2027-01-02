import { baht, PRICE } from "../lib/prices";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { composeStripInBrowser, DEFAULT_CLOUD_LAB, generateShortUuid, previewCard } from "../lib/canvasComposer";
import { getCloudTemplate } from "../lib/templates";
import { AddPhotos, handheld } from "./AddPhotos";
import { api, ApiError, room, type Photo, type Printer, type Role, type StudioEvent, type useLiveList } from "./api";
import { useAuto } from "./auto";
import type { CameraFolder } from "./CameraFolder";
import { ownStyle, ownWords, savedStyle, useSharedStyle, type CardStyle } from "./cardStyle";
import { Dialog } from "./Dialog";
import { FadeImage } from "./FadeImage";
import { groupPhotos } from "./groups";
import { Icon } from "./Icon";
import { usePhotoKeys } from "./keys";
import { LoadMore } from "./LoadMore";
import { Item, Menu } from "./Menu";
import { PhotoRows } from "./PhotoRows";
import { Progress } from "./Progress";
import { QuickStyle, useRoomBeside } from "./QuickStyle";
import type { Sent } from "./QrScreen";
import { Sections, type SectionChange } from "./Sections";
import { printerText } from "./SentPane";
import { SampleKinds, samplesFor, type SampleKind } from "./Samples";
import { StyleTools } from "./StyleTools";
import { useUndo } from "./Undo";
import { CardFine } from "./flow/Develop";
import type { Uploads } from "./useUpload";
import { dayAndClock } from "./when";

/** Which photos are listed, and in what order. */
export interface Look {
  q: string;
  oldest: boolean;
}

/** Stands in for a photo not chosen yet, so the card shows how many are still missing. */
let blank = "";
function emptySlot() {
  if (!blank) {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 200;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#C9D3DE";
    ctx.fillRect(0, 0, 300, 200);
    blank = c.toDataURL("image/png");
  }
  return blank;
}

function Notice(props: { title: string; text: string; action?: string; onAction?: () => void; other?: string; onOther?: () => void }) {
  return (
    <div className="s-notice" role="status">
      <p>
        <b>{props.title}</b>
        {props.text}
      </p>
      {props.onOther && (
        <button type="button" className="txt" onClick={props.onOther}>
          {props.other}
        </button>
      )}
      {props.onAction && (
        <button type="button" className="s-dark" onClick={props.onAction}>
          {props.action}
        </button>
      )}
    </div>
  );
}

export function WorkPane(props: {
  event: StudioEvent;
  role: Role;
  photos: ReturnType<typeof useLiveList<Photo>>;
  /** Photos in the event, whatever is listed now. */
  total: number;
  zone: string;
  onZone: (z: string) => void;
  look: Look;
  onLook: (l: Look) => void;
  printer: Printer;
  camera: CameraFolder;
  uploads: Uploads;
  /** False while the QR covers this screen. */
  active: boolean;
  notify: (m: string) => void;
  onSent: (s: Sent, look: CardStyle) => void;
  /** Making cards by itself, and whether the next one is waiting for the QR to come down. */
  onAuto: (state: "off" | "waiting" | "ready") => void;
  onEventChanged: () => Promise<void>;
  onSetup: () => void;
  /** Stands in for the event's name and buttons above the photos: the Studio's own header says those. */
  bar?: (auto: boolean) => ReactNode;
  /** Said in place of the usual words when there are no photos. */
  empty?: ReactNode;
  /** False while photos from elsewhere are listed. Cards make themselves from new shots only, so `onNeedNew` is asked first. */
  autoOk?: boolean;
  onNeedNew?: () => void;
  /** Opens the packages screen, for the owner. */
  onPlans?: () => void;
  /** An event to play with: nothing in it is kept, and `sendTo` lends its QR when there is an event to lend it. */
  sample?: { kind: SampleKind; owner: boolean; sendTo?: string; onKind: (kind: SampleKind) => void; onOwn: (style: CardStyle) => void };
}) {
  const { event, photos, zone, look, notify, printer, camera, uploads, sample } = props;
  const owner = props.role === "owner";
  const [style, setStyle] = useState<CardStyle>(() => savedStyle(event));
  // An example opens as a finished card, ready to be changed.
  const [picked, setPicked] = useState<Photo[]>(() => (sample ? photos.items.slice(0, getCloudTemplate(style.templateId).photosRequired) : []));
  /** Fewer photos than places, and the team said to repeat them. */
  const [repeat, setRepeat] = useState(false);
  const [copies, setCopies] = useState(0);
  const [styling, setStyling] = useState<false | "frame" | "tone" | "text" | "place">(false);
  const [fining, setFining] = useState(false);
  const [preview, setPreview] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [busy, setBusy] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [finding, setFinding] = useState(false);
  const [dividing, setDividing] = useState(false);
  const [moving, setMoving] = useState<string[] | null>(null);
  const [removing, setRemoving] = useState<Photo | null>(null);
  /** Counts guests, so stepping back never reaches the card of the one before. */
  const [guest, setGuest] = useState(0);
  const [hand] = useState(handheld);

  const template = useMemo(() => getCloudTemplate(style.templateId), [style.templateId]);
  const need = template.photosRequired;
  const missing = Math.max(0, need - picked.length);
  const ready = picked.length > 0 && (missing === 0 || repeat) && !previewError;
  const canPrint = printer.online;
  const printing = canPrint && copies > 0;

  /** The photos last chosen by hand: trying a design with fewer places must not lose the others. */
  const most = useRef<Photo[]>(sample ? photos.items.slice(0, 4) : []);
  const restyle = (part: Partial<CardStyle>) => {
    setStyle((old) => ({ ...old, ...part }));
    if (part.templateId) {
      setPicked(most.current.slice(-getCloudTemplate(part.templateId).photosRequired));
      setRepeat(false);
    }
  };
  const beside = useRoomBeside();
  const history = useUndo(style, restyle, guest);

  // Edits made to the event reach the card. Only a real change there replaces what was chosen here.
  const said = JSON.stringify(ownWords(event));
  const known = useRef({ frame: event.templateId, said });
  useEffect(() => {
    const was = known.current;
    known.current = { frame: event.templateId, said };
    if (was.frame !== event.templateId) restyle({ templateId: event.templateId });
    if (was.said !== said) restyle({ words: JSON.parse(said) });
  }, [event.templateId, said]);

  useSharedStyle(event, style, restyle);

  const cardInput = useMemo(
    () => ({
      template,
      photoUrls: picked.map((p) => p.url),
      fit: style.fit,
      crops: picked.map((p) => style.crops[p.id]),
      filter: style.tone,
      photoLab: style.lab,
      fine: style.fine,
      paper: style.paper,
      branding: {
        title: style.words.title,
        subtitle: style.words.subtitle,
        footerText: style.words.footer,
        watermarkText: event.watermarkEnabled ? event.studioCredit : "",
        accent: event.themeAccent,
        logoUrl: event.logoCardUrl,
        sample: event.plan === "trial",
        mark: event.plan === "first",
      },
    }),
    [template, picked, style, event.watermarkEnabled, event.studioCredit, event.themeAccent, event.logoCardUrl, event.plan]
  );

  useEffect(() => {
    setPreviewError("");
    if (template.plain && !picked.length) return setPreview("");
    let gone = false;
    const t = window.setTimeout(() => {
      const photoUrls = repeat ? cardInput.photoUrls : [...cardInput.photoUrls, ...Array(Math.max(0, need - picked.length)).fill(emptySlot())];
      previewCard({
        ...cardInput,
        photoUrls,
        ...(comparing && { filter: "original" as const, photoLab: DEFAULT_CLOUD_LAB, fine: null }),
      })
        .then((url) => !gone && setPreview(url))
        .catch((err: Error) => !gone && setPreviewError(err.message.includes("LUT") ? err.message : "เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น"));
    }, 120);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
  }, [cardInput, comparing, repeat, need, picked.length, template.plain]);

  const refile = (fix: (p: Photo) => Photo) => {
    photos.change(fix);
    setPicked((old) => old.map(fix));
    most.current = most.current.map(fix);
  };
  const choose = (list: Photo[]) => {
    most.current = list;
    setPicked(list);
    setRepeat(false);
  };
  const toggle = (p: Photo) => {
    // Choosing by hand always wins over the automatic card.
    if (auto.on) auto.hold();
    if (moving) return setMoving(moving.includes(p.id) ? moving.filter((x) => x !== p.id) : [...moving, p.id]);
    if (need === 1) choose([p]);
    else if (picked.some((x) => x.id === p.id)) choose(picked.filter((x) => x.id !== p.id));
    else choose([...picked, p].slice(-need));
  };

  const changeSections = async (c: SectionChange) => {
    try {
      await api(`/events/${event.id}/sections`, "POST", c);
      if (c.action === "rename" || c.action === "remove") {
        const next = c.action === "rename" ? c.to : "";
        refile((p) => (p.folder === c.name ? { ...p, folder: next } : p));
      }
      await props.onEventChanged();
      setDividing(false);
      if (c.action === "add") notify(`เพิ่ม “${c.name}” แล้ว รูปใหม่จะเข้าช่วงนี้`);
      if (c.action === "into") notify(c.name ? `รูปใหม่จะเข้า “${c.name}”` : "รูปใหม่จะไม่แยกช่วง");
      return true;
    } catch (err) {
      notify((err as Error).message);
      return false;
    }
  };
  const movePhotos = async (ids: string[], to: string) => {
    try {
      await api(`/events/${event.id}/photos/move`, "POST", { ids, folder: to });
      refile((p) => (ids.includes(p.id) ? { ...p, folder: to } : p));
      setMoving(null);
      notify(to ? `ย้าย ${ids.length} รูปไป “${to}” แล้ว` : `ย้าย ${ids.length} รูปออกจากช่วงแล้ว`);
      await photos.refresh();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const send = async (): Promise<boolean> => {
    if (busy || !ready) return false;
    setBusy(true);
    try {
      const card = await composeStripInBrowser(cardInput);
      if (sample && !sample.sendTo) {
        props.onSent({ uuid: generateShortUuid(), guestUrl: "", image: card.stripDataUrl }, style);
        return true;
      }
      // A code clash is nearly impossible; if it happens, the card is sent again under a new one.
      for (let attempt = 0; ; attempt++) {
        const uuid = generateShortUuid();
        const fd = new FormData();
        fd.append("uuid", uuid);
        fd.append("templateId", template.id);
        fd.append("folder", picked[0].folder || "");
        fd.append("filter", style.tone);
        if (sample) fd.append("sample", "1");
        else fd.append("photoIds", picked.map((p) => p.id).join(","));
        fd.append("printNow", String(printing));
        fd.append("copies", String(Math.max(1, copies)));
        fd.append("widthPx", String(card.printWidth));
        fd.append("heightPx", String(card.printHeight));
        fd.append("strip", card.stripBlob, `strip_${uuid}.jpg`);
        if (!sample) fd.append("print", card.printBlob, `print_${uuid}.jpg`);
        try {
          const d = await api(`/events/${sample?.sendTo || event.id}/strips`, "POST", fd);
          const used = new Set(picked.map((p) => p.id));
          photos.change((p) => (used.has(p.id) ? { ...p, made: true } : p));
          props.onSent({ uuid: d.uuid, guestUrl: d.guestUrl, image: card.stripDataUrl, printing: Boolean(d.printQueueId) }, style);
          if (sample) return true;
          // The next guest starts with an empty card in the same style.
          choose([]);
          setStyle((old) => ({ ...old, crops: {} }));
          setGuest((n) => n + 1);
          setStyling(false);
          return true;
        } catch (err) {
          if (!(err instanceof ApiError && err.code === "UUID_TAKEN") || attempt >= 2) throw err;
        }
      }
    } catch (err) {
      notify((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const auto = useAuto({ eventId: event.id, photos: photos.items, need, ready: props.active && !styling && !fining && !moving && !removing && !dividing, refresh: photos.refresh, onSet: choose, onMake: send });
  /** Turned on while other photos were listed: starts once the new shots are in, so none of the old ones counts as new. */
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (!wanted || props.autoOk === false || !photos.loaded) return;
    setWanted(false);
    void auto.start();
  }, [wanted, props.autoOk, photos.loaded]);
  // While cards make themselves the design stays put, so a stray press cannot change it between guests.
  const quick = beside && (!auto.on || auto.held);
  const examples = useMemo(() => samplesFor(event.kind).map((s) => ({ src: s.thumb })), [event.kind]);
  const autoState = !auto.on || auto.held ? "off" : auto.full ? "ready" : "waiting";
  useEffect(() => props.onAuto(autoState), [autoState]);

  const show = async (p: Photo, on: boolean) => {
    try {
      const d = await api(`/photos/${p.id}/share`, "POST", { on });
      refile((x) => (x.id === p.id ? { ...x, share: d.share } : x));
      notify(on ? "แขกเห็นรูปนี้แล้ว" : "ซ่อนแล้ว รูปจะหายจากอัลบั้มภายใน 2 นาที");
    } catch (err) {
      notify((err as Error).message);
    }
  };
  const makeCover = async (p: Photo) => {
    try {
      await api(`/events/${event.id}/cover`, "POST", { photoId: p.id });
      notify("ตั้งเป็นภาพปกอัลบั้มแล้ว");
      await props.onEventChanged();
    } catch (err) {
      notify((err as Error).message);
    }
  };
  const remove = async (p: Photo) => {
    try {
      await api(`/photos/${p.id}`, "DELETE");
      choose(picked.filter((x) => x.id !== p.id));
      setRemoving(null);
      notify("ลบรูปแล้ว");
      await photos.refresh();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  usePhotoKeys({
    active: props.active && !busy && !styling && !fining,
    single: need === 1 && !moving,
    onEnter: () => {
      if (!moving) void send();
    },
  });

  const groups = useMemo(() => groupPhotos(photos.items), [photos.items]);
  // The list knows best whether guests see it; the picked copy may be older.
  const last = picked[picked.length - 1];
  const chosen = last && (photos.items.find((p) => p.id === last.id) ?? last);
  const quota = room(event, props.total);
  const full = Boolean(quota?.full);
  const count = `${props.total.toLocaleString("th-TH")} รูป`;
  const [dot, state] = sample
    ? ["", "งานตัวอย่าง ไม่นับในรูปฟรี"]
    : camera.on
    ? camera.trouble && !full
      ? ["warn", "กล้องมีปัญหา"]
      : ["ok", `กล้องต่ออยู่ มีแล้ว ${count}`]
    : camera.cutOff
      ? ["warn", "กล้องไม่ได้ต่ออยู่"]
      : ["", props.total ? `มีแล้ว ${count}` : "ยังไม่มีรูป"];
  const hint = !picked.length
    ? "แตะรูปเพื่อเริ่ม"
    : missing
      ? quick
        ? `เลือก ${picked.length}/${need} รูป`
        : `เลือกแล้ว ${picked.length} จาก ${need} รูป`
      : need === 1
        ? "เลือกรูปแล้ว"
        : `ครบ ${need} รูปแล้ว`;

  const tile = (p: Photo, onLoad: (e: React.SyntheticEvent<HTMLImageElement>) => void) => {
    const at = moving ? moving.indexOf(p.id) : picked.findIndex((x) => x.id === p.id);
    const notes = [p.share === "hidden" && "ซ่อนจากแขก", p.made && "ทำการ์ดแล้ว"].filter(Boolean).join(" ");
    return (
      <button type="button" className={p.share === "hidden" ? "hid" : undefined} aria-pressed={at >= 0} aria-label={`${p.filename} ${notes}`.trim()} onClick={() => toggle(p)}>
        <img src={p.thumbUrl} alt="" loading="lazy" decoding="async" onLoad={onLoad} />
        {p.share === "hidden" && <i className="off">ซ่อน</i>}
        {p.made && at < 0 && <i className="used">✓</i>}
        {at >= 0 && <i className="pin">{!moving && need > 1 ? at + 1 : "✓"}</i>}
      </button>
    );
  };

  return (
    <div className={styling ? "s-work styling" : "s-work"}>
      {styling ? (
        <StyleTools
          start={styling}
          style={style}
          onChange={restyle}
          picked={picked}
          sample={photos.items[0]}
          examples={examples}
          accent={event.themeAccent}
          logo={event.logoCardUrl || ""}
          onFine={() => setFining(true)}
          onCompare={setComparing}
          history={history}
          onReset={() => restyle(ownStyle(event))}
          onDone={() => setStyling(false)}
        />
      ) : (
        <section className="s-photos" aria-label="รูปจากงาน">
          {props.bar?.(auto.on)}
          <div className="s-head" hidden={Boolean(props.bar)}>
            <div>
              <h1>{event.name}</h1>
              <p className="s-live" role="status">
                {dot && <i className={dot} />}
                {state}
              </p>
            </div>
            {sample ? (
              <div className="s-acts">
                <button type="button" className="s-dark" onClick={() => sample.onOwn(style)}>
                  ใช้กับรูปของฉัน
                </button>
              </div>
            ) : (
              <div className="s-acts">
                {hand && (
                  <AddPhotos uploads={uploads} camera className="s-pill" label="ถ่ายรูป">
                    <Icon name="camera" />
                    <span className="s-word">ถ่ายรูป</span>
                  </AddPhotos>
                )}
                <AddPhotos uploads={uploads} className="s-pill" label={hand ? "เลือกจากแกลเลอรี" : "เพิ่มรูป"}>
                  <Icon name={hand ? "image" : "plus"} />
                  <span className="s-word">{hand ? "แกลเลอรี" : "เพิ่มรูป"}</span>
                </AddPhotos>
                <Menu
                  label="เพิ่มเติม"
                  className="s-pill"
                  face={
                    <>
                      <Icon name="more" />
                      <span className="s-word">เพิ่มเติม</span>
                    </>
                  }
                >
                  <Item onClick={() => setFinding(true)}>ค้นหาจากชื่อไฟล์</Item>
                  <Item onClick={() => props.onLook({ ...look, oldest: !look.oldest })}>{look.oldest ? "เรียงใหม่ไปเก่า" : "เรียงเก่าไปใหม่"}</Item>
                  {event.folders.length === 0 && <Item onClick={() => setDividing(true)}>แบ่งรูปเป็นช่วงของงาน</Item>}
                  {event.folders.length > 0 && photos.items.length > 0 && <Item onClick={() => setMoving([])}>ย้ายรูปไปช่วงอื่น</Item>}
                  <Item onClick={props.onSetup}>{hand ? "ต่อกล้องหรือมือถือ" : "ตั้งค่ากล้อง"}</Item>
                </Menu>
              </div>
            )}
          </div>
          {sample && <SampleKinds value={sample.kind} onChange={sample.onKind} />}

          {quota && !event.askedPlan && (quota.near || quota.over) && (
            <Notice
              title={quota.over ? `เกิน ${quota.base} รูปฟรีแล้ว ถ่ายต่อได้เลย` : `รูปฟรีเหลืออีก ${quota.left} รูป`}
              text={
                quota.today
                  ? `วันงานเราไม่หยุดรับรูป ${props.onPlans ? "ขอเปิดงานจริงไว้ แล้วจ่ายหลังจบงานได้" : "แจ้งเจ้าของให้ขอเปิดงานจริงหลังจบงาน"}`
                  : `ครบ ${quota.base} รูปแล้วรับรูปใหม่ไม่ได้ ยกเว้นในวันงาน ${props.onPlans ? "ถ้าต้องใช้มากกว่านี้ ขอเปิดงานจริงไว้ก่อน" : "แจ้งเจ้าของถ้าต้องใช้มากกว่านี้"}`
              }
              action={`ขอเปิดงานจริง เริ่ม ${baht(PRICE.signature)}`}
              onAction={props.onPlans}
            />
          )}
          {full &&
            (event.askedPlan ? (
              <Notice title="ส่งคำขอเปิดงานแล้ว" text="เราจะติดต่อกลับเรื่องการจ่ายเงิน ระหว่างนี้ทำการ์ดจากรูปที่มีอยู่ต่อได้" />
            ) : (
              <Notice
                title={`ครบ ${quota!.base} รูปฟรีแล้ว`}
                text={
                  props.onPlans
                    ? "ทำการ์ดจากรูปที่มีอยู่ต่อได้ แต่รับรูปใหม่ไม่ได้จนกว่าจะเปิดงานจริง"
                    : "ทำการ์ดจากรูปที่มีอยู่ต่อได้ แจ้งเจ้าของให้ขอเปิดงานจริง เพื่อรับรูปใหม่"
                }
                action={`ขอเปิดงานจริง เริ่ม ${baht(PRICE.signature)}`}
                onAction={props.onPlans}
              />
            ))}
          {camera.cutOff ? (
            <Notice
              title={camera.lostAt ? `กล้องหลุดตั้งแต่ ${dayAndClock(camera.lostAt)}` : "กล้องหลุด"}
              text={camera.trouble || "ถ่ายต่อได้เลย พอต่อกล้องแล้วรูปที่ค้างจะขึ้นเอง ถ้าเบราว์เซอร์ถาม กดอนุญาต"}
              action={camera.opening ? "กำลังต่อ" : "ต่อกล้องอีกครั้ง"}
              onAction={() => void camera.resume()}
              other="เลือกโฟลเดอร์อื่น"
              onOther={props.onSetup}
            />
          ) : (
            camera.trouble && !full && <Notice title="กล้องมีปัญหา" text={camera.trouble} action="ตั้งค่ากล้อง" onAction={props.onSetup} />
          )}

          {!props.bar && (event.folders.length > 0 || dividing) && (
            <Sections
              key={dividing ? "adding" : "shown"}
              adding={dividing}
              onCancel={() => setDividing(false)}
              names={event.folders}
              current={zone}
              onCurrent={(z) => {
                props.onZone(z);
                setMoving((m) => m && []);
              }}
              into={event.activeFolder}
              onChange={changeSections}
              canEdit={owner}
              moving={moving}
              onMoving={setMoving}
              shown={photos.items.map((p) => p.id)}
              onMove={movePhotos}
            />
          )}
          {finding && (
            <div className="s-find">
              <input
                id="photo-search"
                type="search"
                autoFocus
                aria-label="ชื่อไฟล์"
                placeholder="ชื่อไฟล์"
                value={look.q}
                onChange={(e) => props.onLook({ ...look, q: e.target.value })}
              />
              {look.q.trim() && photos.loaded && (
                <span className="mute" role="status">
                  พบ {photos.total} รูป
                </span>
              )}
              <button
                type="button"
                className="txt"
                onClick={() => {
                  setFinding(false);
                  props.onLook({ ...look, q: "" });
                }}
              >
                เลิกค้นหา
              </button>
            </div>
          )}

          <div className="s-groups">
            {groups.map((g, i) => {
              const fresh = i === 0 && !look.oldest;
              const left = g.items.filter((p) => !p.made);
              const pick = left.slice(0, need);
              const all = pick.length > 0 && pick.length === picked.length && pick.every((p) => picked.some((x) => x.id === p.id));
              const few = g.items.length <= 3;
              return (
                <section key={g.items[g.items.length - 1].id} className={fresh ? "fresh" : few ? "few" : undefined}>
                  <header>
                    <h2>
                      {sample ? "รูปตัวอย่าง" : dayAndClock(g.at)}{" "}
                      {sample ? null : g.done ? <span>✓ ทำการ์ดแล้ว</span> : fresh && Date.now() - g.at < 600_000 && <span className="new">เพิ่งถ่าย</span>}
                    </h2>
                    {moving ? (
                      <button type="button" className="s-pill" onClick={() => setMoving([...new Set([...moving, ...g.items.map((p) => p.id)])])}>
                        เลือกกลุ่มนี้
                      </button>
                    ) : (
                      need > 1 &&
                      pick.length > 0 &&
                      !all && (
                        <button type="button" className="s-pill" onClick={() => choose(pick)}>
                          {left.length > need ? `เลือก ${need} รูปล่าสุด` : "เลือกกลุ่มนี้"}
                        </button>
                      )
                    )}
                  </header>
                  <PhotoRows items={g.items} perRow={hand && window.innerWidth < 700 ? 3 : few ? 3 : fresh ? 4 : 6} upright={5}>
                    {tile}
                  </PhotoRows>
                </section>
              );
            })}
          </div>

          {photos.loaded && photos.items.length === 0 && (
            <div className="s-none">
              {props.empty ? (
                props.empty
              ) : look.q.trim() ? (
                <p className="mute">ไม่พบชื่อไฟล์นี้</p>
              ) : (
                <>
                  <h2>{zone ? `ยังไม่มีรูปใน “${zone}”` : "รูปแรกจะขึ้นตรงนี้"}</h2>
                  <p className="mute">{camera.on ? "กล้องต่ออยู่ ถ่ายได้เลย" : hand ? "ถ่ายด้วยเครื่องนี้ หรือรอรูปจากกล้องที่ต่อกับคอม" : "ต่อครั้งเดียว จากนั้นถ่ายแล้วรูปขึ้นเอง"}</p>
                  {!camera.on && (
                    <button type="button" className="s-big navy" onClick={props.onSetup}>
                      ต่อกล้องหรือมือถือ
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          <LoadMore next={photos.next} onMore={photos.loadMore} />
          {!props.bar && (uploads.progress || uploads.failed.length > 0) && (
            <div className="s-sending">
              {uploads.progress && <Progress label="กำลังเพิ่มรูป อย่าเพิ่งปิดหน้านี้" {...uploads.progress} />}
              {uploads.failed.length > 0 && (
                <div className="row bad" role="alert">
                  เพิ่มไม่สำเร็จ {uploads.failed.length} รูป
                  <button type="button" className="txt" onClick={() => void uploads.upload(uploads.failed)}>
                    ลองใหม่
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section className="s-card" aria-label="การ์ด">
        {!styling && (
          <div className="s-card-head">
            <span role="status">{hint}</span>
            <div>
              {picked.length > 0 && (!auto.on || auto.held) && (
                <button type="button" className="s-pill" onClick={() => choose([])}>
                  เลือกใหม่
                </button>
              )}
              {chosen && (chosen.share || owner) && (
                <Menu label="ตัวเลือกของรูปที่เลือก" className="s-pill s-only" face={<Icon name="more" />}>
                  <p className="s-which">
                    <img src={chosen.thumbUrl} alt="" />
                    <span>
                      {picked.length > 1 ? `รูปที่ ${picked.length}` : "รูปนี้"}
                      <small>{chosen.filename}</small>
                    </span>
                  </p>
                  {chosen.share && (
                    <Item onClick={() => void show(chosen, chosen.share === "hidden")}>{chosen.share === "shown" ? "ซ่อนรูปนี้จากแขก" : "ให้แขกเห็นรูปนี้"}</Item>
                  )}
                  {owner && <Item onClick={() => void makeCover(chosen)}>ใช้รูปนี้เป็นปกอัลบั้ม</Item>}
                  {owner && (
                    <Item bad onClick={() => setRemoving(chosen)}>
                      ลบรูปนี้
                    </Item>
                  )}
                </Menu>
              )}
            </div>
          </div>
        )}
        <div className="s-sheet">
          {previewError ? <p role="alert">{previewError}</p> : preview ? <FadeImage src={preview} alt="ตัวอย่างการ์ด" /> : <p>การ์ดจะขึ้นตรงนี้</p>}
        </div>
        {!styling && (
          <div className="s-card-foot">
            {quick ? (
              <QuickStyle
                style={style}
                onChange={restyle}
                picked={picked}
                sample={photos.items[0]}
                examples={examples}
                accent={event.themeAccent}
                logo={event.logoCardUrl || ""}
                onOpen={setStyling}
                onFine={() => setFining(true)}
                onUndo={history.canUndo ? history.undo : undefined}
              />
            ) : (
              <div className="s-frame">
                <b>{template.name}</b>
                <button type="button" className="s-pill" onClick={() => setStyling("frame")}>
                  <Icon name="brush" />
                  แต่งการ์ด
                </button>
              </div>
            )}
            {!quick && !template.plain && !style.words.title && !style.words.subtitle && !style.words.footer && (
              <button type="button" className="s-plain" onClick={() => setStyling("text")}>
                ใส่ชื่อหรือข้อความบนการ์ด
              </button>
            )}
            {!sample && (
              <div className="s-auto">
                <label>
                  <span>
                    <b>อัตโนมัติ</b>
                    <small>{need > 1 ? `ครบทุก ${need} รูป QR ขึ้นเอง` : "ถ่ายแล้ว QR ขึ้นเอง"}</small>
                  </span>
                  <input
                    id="auto-cards"
                    type="checkbox"
                    role="switch"
                    checked={auto.on || wanted}
                    onChange={(e) => {
                      choose([]);
                      if (e.target.checked && props.autoOk === false) {
                        setWanted(true);
                        props.onNeedNew?.();
                      } else if (e.target.checked) void auto.start();
                      else auto.stop();
                    }}
                  />
                </label>
                {auto.on && (
                  <div role="status">
                    {auto.held ? (
                      <>
                        <span>หยุดไว้ เลือกรูปเองได้</span>
                        <button type="button" className="s-pill" onClick={auto.resume}>
                          ทำต่ออัตโนมัติ
                        </button>
                      </>
                    ) : auto.full ? (
                      <>
                        <span>{busy ? "กำลังสร้าง QR" : `สร้าง QR ใน ${auto.left} วินาที`}</span>
                        <button type="button" className="s-pill" disabled={busy} onClick={auto.hold}>
                          หยุดก่อน
                        </button>
                        <button type="button" className="s-pill" disabled={busy} onClick={auto.skip}>
                          ไม่ใช้ชุดนี้
                        </button>
                      </>
                    ) : (
                      <span>{auto.count ? `ได้แล้ว ${auto.count} จาก ${need} รูป` : "พร้อมแล้ว ถ่ายได้เลย เปิดไว้เครื่องเดียวพอ"}</span>
                    )}
                  </div>
                )}
              </div>
            )}
            {/* Nothing can be printed until the card is full, and both rows together push the main button off a short screen. */}
            {canPrint && !(picked.length > 0 && missing > 0 && !repeat) && (
              <div className="s-frame">
                <b role="status">{copies ? `พิมพ์ ${copies} แผ่น` : "ไม่พิมพ์"}</b>
                <span>
                  <button type="button" className="s-pill s-only" aria-label="ลดจำนวนพิมพ์" disabled={!copies} onClick={() => setCopies(copies - 1)}>
                    −
                  </button>
                  <button type="button" className="s-pill s-only" aria-label="เพิ่มจำนวนพิมพ์" disabled={copies >= 10} onClick={() => setCopies(copies + 1)}>
                    +
                  </button>
                </span>
              </div>
            )}
            {picked.length > 0 && missing > 0 && !repeat && (
              <button type="button" className="s-plain" onClick={() => setRepeat(true)}>
                ใช้รูปที่เลือกซ้ำให้ครบ
              </button>
            )}
            <button type="button" className="s-big" title="กด Enter ได้" disabled={busy || !ready} onClick={() => void send()}>
              {busy ? "กำลังสร้าง" : !ready && !previewError ? `เลือกอีก ${missing} รูป` : printing ? "สร้างการ์ดและพิมพ์" : "สร้างการ์ด"}
            </button>
            {printer.state && !printer.online && <p className="s-warn">{printerText(printer)}</p>}
          </div>
        )}
      </section>

      {fining && (
        <CardFine
          event={event}
          items={picked.length ? picked : photos.items.slice(0, 1)}
          owner={sample ? sample.owner : owner}
          style={style}
          onUse={restyle}
          onClose={() => setFining(false)}
          notify={notify}
        />
      )}
      {removing && (
        <Dialog title="ลบรูปนี้" onClose={() => setRemoving(null)}>
          <div className="stack">
            <img className="s-first" src={removing.thumbUrl} alt={removing.filename} />
            <p>รูปต้นฉบับจะถูกลบถาวรและกู้คืนไม่ได้ การ์ดที่ทำจากรูปนี้แล้วยังอยู่</p>
            <button type="button" className="go" onClick={() => void remove(removing)}>
              ลบถาวร
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
