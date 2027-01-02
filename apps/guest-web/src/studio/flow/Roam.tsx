import { useEffect, useState } from "react";
import { AddPhotos, handheld } from "../AddPhotos";
import { api, type Photo, type StudioEvent, type useLiveList } from "../api";
import type { CameraFolder } from "../CameraFolder";
import type { Uploads } from "../useUpload";
import { Develop, lookName } from "./Develop";
import { FullQr, nameOf, Net, PeopleTabs, QrSide, SendBar, Viewer } from "./Side";
import { count, pushOut, type Work } from "./work";
import { num } from "./words";

export type State = "wait" | "out" | "hidden";
const NAMES: [State, string][] = [
  ["wait", "รอคัด"],
  ["out", "ปล่อยแล้ว"],
  ["hidden", "ซ่อน"],
];
const DO: Record<State, string> = { hidden: "ซ่อน", wait: "กลับไปรอคัด", out: "ปล่อยให้แขกเห็น" };
const SAID: Record<State, string> = { hidden: "ซ่อนแล้ว", wait: "กลับไปรอคัด", out: "ปล่อยแล้ว" };

/** Candid photos: brought in from any device, and shown to guests once somebody has chosen them. */
export function Roam(props: {
  event: StudioEvent;
  photos: ReturnType<typeof useLiveList<Photo>>;
  work: Work | null;
  mine: string;
  by: string | null;
  onBy: (id: string | null) => void;
  state: State;
  onState: (s: State) => void;
  camera: CameraFolder;
  uploads: Uploads;
  owner: boolean;
  onChanged: () => Promise<unknown>;
  onEventChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { event, photos, work, state, notify, uploads } = props;
  const [narrow, setNarrow] = useState(false);
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [dev, setDev] = useState<{ mode: "one" | "many" | "look"; items: Photo[]; start?: string } | null>(null);
  const [undo, setUndo] = useState<{ ids: string[]; from: State } | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(Boolean(event.roamAuto));
  useEffect(() => setAuto(Boolean(event.roamAuto)), [event.roamAuto]);
  useEffect(() => setPicked([]), [state, props.by]);
  const many = props.by === null && new Set(photos.items.map((p) => p.by || "")).size > 1;
  const n = (s: State) => count(work, { duty: "roam", state: s, ...(props.by !== null && { by: props.by }) });
  const every = photos.items.length > 0 && picked.length === photos.items.length;
  const hand = handheld();

  const move = async (ids: string[], to: State, from: State, quiet = false) => {
    if (busy || !ids.length) return;
    setBusy(true);
    try {
      // Everything on screen was picked and more is still to load: the ones not loaded yet go along.
      const all = every && ids.length === picked.length && photos.next && from === "wait" && props.by === null;
      const d = await api(`/events/${event.id}/release`, "POST", all ? { all: true, to } : { ids, to });
      setPicked([]);
      setUndo(quiet || all ? null : { ids, from });
      notify(`${SAID[to]} ${num(all ? d.changed : ids.length)} รูป`);
      await props.onChanged();
      if (to === "out") {
        void pushOut(event.id).then(
          () => props.onChanged(),
          () => notify("ปล่อยแล้ว กำลังส่งให้แขก เน็ตกลับมาจะส่งต่อเอง")
        );
      }
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const rule = async (on: boolean) => {
    if (on === auto) return;
    setAuto(on);
    try {
      await api(`/events/${event.id}`, "PATCH", { roamAuto: on });
      notify(on ? "รูปใหม่จะขึ้นให้แขกเห็นเอง" : "รูปใหม่จะรอคัดก่อน");
      await props.onEventChanged();
    } catch (err) {
      setAuto(!on);
      notify((err as Error).message);
    }
  };
  const moves = (go: (to: State) => void) =>
    (["hidden", "wait", "out"] as State[])
      .filter((k) => k !== state)
      .map((k) => <button key={k} type="button" className={k === "out" ? "go" : "pill"} disabled={busy} onClick={() => go(k)}>{DO[k]}</button>);
  const one = (p: Photo, to: State) => {
    // The next picture takes its place, so choosing goes on without closing.
    const at = photos.items.findIndex((x) => x.id === p.id);
    const next = photos.items[at + 1] || photos.items[at - 1];
    setOpen(next && next.id !== p.id ? next.id : "");
    void move([p.id], to, state);
  };
  return (
    <main className={narrow ? "bdw rmw qh" : "bdw rmw"}>
      <section className="wall">
        <div className="ub">
          {hand && <AddPhotos uploads={uploads} camera className="pill">ถ่าย</AddPhotos>}
          <AddPhotos uploads={uploads} className="go">เลือกรูป<span className="xx">จากเครื่อง</span></AddPhotos>
          {props.owner && (
            <div className="tw au" role="group" aria-label="แขกเห็นรูปเมื่อไร">
              <button type="button" aria-pressed={!auto} onClick={() => void rule(false)}>คัดก่อน</button>
              <button type="button" className={auto ? "kn on" : "kn"} tabIndex={-1} aria-hidden="true" onClick={() => void rule(!auto)} />
              <button type="button" aria-pressed={auto} onClick={() => void rule(true)}><span className="xx">ปล่อย</span>อัตโนมัติ</button>
            </div>
          )}
          <div className="up">
            <SendBar uploads={uploads} idle={props.camera.on ? undefined : auto ? "แขกเห็นทันทีที่ส่ง" : "แขกยังไม่เห็นจนกว่าจะปล่อย"} onShow={() => (props.onBy(null), props.onState(auto ? "out" : "wait"))} />
            {uploads.q.state === "idle" && <Net camera={props.camera} uploads={uploads} offline={photos.offline} />}
          </div>
        </div>
        <div className="wb">
          <div className="seg vw" role="group" aria-label="กลุ่มรูป">
            {NAMES.map(([k, name]) => (
              <button key={k} type="button" aria-pressed={state === k} onClick={() => (setUndo(null), props.onState(k))}>{name} <span>{num(n(k))}</span></button>
            ))}
          </div>
          <PeopleTabs work={work} duty="roam" mine={props.mine} by={props.by} onBy={props.onBy} />
          <span className="sp" />
          {props.owner && <button type="button" className="pill" onClick={() => setDev({ mode: "look", items: photos.items })}>โทน: {lookName(event.looks?.roam)}</button>}
          {undo && <button type="button" className="lnk" onClick={() => void move(undo.ids, undo.from, state, true)}>ย้อนกลับ</button>}
          {photos.items.length > 0 && <button type="button" className="lnk" onClick={() => setPicked(every ? [] : photos.items.map((p) => p.id))}>{every ? "ไม่เลือกเลย" : "เลือกทั้งหมด"}</button>}
          <button type="button" className="pill qs" onClick={() => setNarrow(false)}>แสดง QR</button>
        </div>
        <div className="pg">
          {photos.items.map((p) => (
            <div key={p.id} className="gi">
              <button type="button" onClick={() => setOpen(p.id)}>
                <img src={p.thumbUrl} alt="ดูรูปใหญ่" loading="lazy" decoding="async" />
                {many && <span className="by2">{nameOf(work, p.by, props.mine)}</span>}
              </button>
              <button type="button" className="tk" aria-pressed={picked.includes(p.id)} aria-label="เลือกรูปนี้" onClick={() => setPicked((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))}>✓</button>
            </div>
          ))}
          {photos.loaded && !photos.items.length && <p className="mt">{!count(work, { duty: "roam" }) ? "ยังไม่มีรูปของงานนี้" : state === "wait" ? "ไม่มีรูปรอคัดแล้ว" : "ยังไม่มีรูปในกลุ่มนี้"}</p>}
          {photos.next && <button type="button" className="more" onClick={() => void photos.loadMore()}>ดูรูปก่อนหน้านี้</button>}
        </div>
        <div className="act ab" hidden={!picked.length}>
          <b>เลือก {num(every && photos.next && state === "wait" && props.by === null ? photos.total : picked.length)} รูป</b>
          <button type="button" className="lnk" onClick={() => setPicked([])}>ไม่เลือก</button>
          <span className="sp" />
          <button type="button" className="pill" onClick={() => setDev({ mode: picked.length > 1 ? "many" : "one", items: photos.items.filter((p) => picked.includes(p.id)) })}>แต่งรูป</button>
          {moves((to) => void move(picked, to, state))}
        </div>
      </section>
      <QrSide event={event} line={`แขกเห็นแล้ว ${num(count(work, { duty: "roam", state: "out" }))} รูป`} onHide={() => setNarrow(true)} onFull={() => setFull(true)} />
      {full && <FullQr event={event} onClose={() => setFull(false)} />}
      {dev && (
        <Develop
          event={event}
          mode={dev.mode}
          duty="roam"
          items={dev.items.map((p) => photos.items.find((x) => x.id === p.id) ?? p)}
          start={dev.start}
          owner={props.owner}
          onPhoto={(id, change) => photos.change((x) => (x.id === id ? { ...x, ...change } : x))}
          onChanged={() => (setPicked([]), props.onChanged())}
          onEventChanged={props.onEventChanged}
          onClose={(last) => (setDev(null), dev.start && setOpen(last || ""))}
          notify={notify}
        />
      )}
      {open && (
        <Viewer items={photos.items} id={open} onId={setOpen} onClose={() => setOpen("")} total={photos.total} by={(p) => (many ? nameOf(work, p.by, props.mine) : "")}>
          {(p) => <div className="dos"><button type="button" className="pill" onClick={() => (setOpen(""), setDev({ mode: "one", items: photos.items, start: p.id }))}>แต่งรูป</button>{moves((to) => one(p, to))}</div>}
        </Viewer>
      )}
    </main>
  );
}
