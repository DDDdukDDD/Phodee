import { useState } from "react";
import { AddPhotos, handheld } from "../AddPhotos";
import { api, type Photo, type StudioEvent, type useLiveList } from "../api";
import type { CameraFolder } from "../CameraFolder";
import type { Uploads } from "../useUpload";
import { Develop, lookName } from "./Develop";
import { FullQr, nameOf, Net, PeopleTabs, QrSide, SendBar, useFresh, Viewer } from "./Side";
import { count, isLegacy, pushOut, type Work } from "./work";
import { num } from "./words";

/** Backdrop: every photo goes to the guests by itself. The newest is large, so the team sees at a glance that it arrived. */
export function Wall(props: {
  event: StudioEvent;
  photos: ReturnType<typeof useLiveList<Photo>>;
  work: Work | null;
  mine: string;
  by: string | null;
  onBy: (id: string | null) => void;
  camera: CameraFolder;
  uploads: Uploads;
  owner: boolean;
  away: React.ReactNode;
  onChanged: () => Promise<unknown>;
  onEventChanged: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const { event, photos, work, notify } = props;
  const legacy = isLegacy(event);
  const [narrow, setNarrow] = useState(false);
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState("");
  const [asking, setAsking] = useState("");
  /** The photo being developed, or "look" for the tone of every new one. */
  const [dev, setDev] = useState("");
  const { ref, fresh, toTop } = useFresh(photos.items, `${event.id}|${props.by}`);
  const many = !props.by && new Set(photos.items.map((p) => p.by || "")).size > 1;
  const hid = (p: Photo) => (legacy ? p.share === "hidden" : p.state === "hidden");
  const seen = legacy ? photos.total : count(work, { duty: "backdrop", state: "out" });

  const show = async (p: Photo, on: boolean) => {
    try {
      if (legacy) await api(`/photos/${p.id}/share`, "POST", { on });
      else {
        await api(`/events/${event.id}/release`, "POST", { ids: [p.id], to: on ? "out" : "hidden" });
        if (on) await pushOut(event.id);
      }
      photos.change((x) => (x.id === p.id ? { ...x, state: on ? "out" : "hidden", share: on ? "shown" : legacy ? "hidden" : "" } : x));
      notify(on ? "แขกเห็นรูปนี้แล้ว" : `ซ่อนแล้ว จะหายจากมือถือแขกภายใน ${seen < 500 ? "ครึ่งนาที" : "2 นาที"}`);
      await props.onChanged();
    } catch (err) {
      notify((err as Error).message);
    }
  };
  const remove = async (p: Photo) => {
    try {
      await api(`/photos/${p.id}`, "DELETE");
      setAsking("");
      setOpen("");
      notify("ลบรูปแล้ว");
      await props.onChanged();
    } catch (err) {
      notify((err as Error).message);
    }
  };
  return (
    <main className={narrow ? "bdw qh" : "bdw"}>
      <section className="wall">
        <div>
          <div className="wb">
            <PeopleTabs work={work} duty="backdrop" mine={props.mine} by={props.by} onBy={props.onBy} counts />
            {photos.loaded && <b>{num(photos.total)} รูป</b>}
            <span className="sp" />
            <Net camera={props.camera} uploads={props.uploads} offline={photos.offline} />
            {handheld() && (
              <>
                <AddPhotos uploads={props.uploads} camera className="go sm1">ถ่ายรูป</AddPhotos>
                <AddPhotos uploads={props.uploads} className="pill">แกลเลอรี</AddPhotos>
              </>
            )}
            {props.owner && !legacy && <button type="button" className="pill" onClick={() => setDev("look")}>โทน: {lookName(event.looks?.backdrop)}</button>}
            <button type="button" className="pill qs" onClick={() => setNarrow(false)}>แสดง QR</button>
          </div>
          {props.uploads.q.state !== "idle" && <div className="up up1"><SendBar uploads={props.uploads} /></div>}
        </div>
        <div className="pg" ref={ref}>
          {fresh > 0 && <div className="nw"><button type="button" onClick={toTop}>↑ รูปใหม่ {num(fresh)}</button></div>}
          {photos.items.map((p, i) => (
            <button key={p.id} type="button" className={`${i ? "" : "one"} ${hid(p) ? "hid" : ""}`} onClick={() => setOpen(p.id)}>
              {/* The small copy holds the place until the large one is in. */}
              <img src={i ? p.thumbUrl : p.url} style={i ? undefined : { backgroundImage: `url("${p.thumbUrl}")` }} alt="ดูรูปใหญ่" loading={i > 11 ? "lazy" : undefined} decoding="async" />
              {hid(p) ? <span className="tag">ซ่อนจากแขก</span> : !i && <span className="tag">ล่าสุด</span>}
              {many && <span className="by2">{nameOf(work, p.by, props.mine)}</span>}
            </button>
          ))}
          {photos.loaded && !photos.items.length && (props.away || <p className="mt">{props.by !== null ? "ยังไม่มีรูปของคนนี้" : "ยังไม่มีรูป ถ่ายแล้วรูปจะขึ้นที่นี่เอง"}</p>)}
          {photos.next && <button type="button" className="more" onClick={() => void photos.loadMore()}>ดูรูปก่อนหน้านี้</button>}
        </div>
      </section>
      <QrSide event={event} line={`${num(seen)} รูปในอัลบั้ม`} onHide={() => setNarrow(true)} onFull={() => setFull(true)} />
      {full && <FullQr event={event} onClose={() => setFull(false)} />}
      {dev && (
        <Develop
          event={event}
          mode={dev === "look" ? "look" : "one"}
          duty="backdrop"
          items={photos.items}
          start={dev}
          owner={props.owner}
          onPhoto={(id, change) => photos.change((x) => (x.id === id ? { ...x, ...change } : x))}
          onChanged={props.onChanged}
          onEventChanged={props.onEventChanged}
          onClose={(last) => (setDev(""), dev !== "look" && setOpen(last || ""))}
          notify={notify}
        />
      )}
      {open && (
        <Viewer items={photos.items} id={open} onId={(id) => (setOpen(id), setAsking(""))} onClose={() => (setOpen(""), setAsking(""))} total={photos.total} by={(p) => (many ? nameOf(work, p.by, props.mine) : "")} hid={hid}>
          {(p) =>
            asking === p.id ? (
              <>
                <button type="button" className="pill dng" onClick={() => void remove(p)}>ลบถาวร</button>
                <button type="button" className="pill" onClick={() => setAsking("")}>ไม่ลบ</button>
              </>
            ) : (
              <>
                <button type="button" className="pill" onClick={() => (setOpen(""), setDev(p.id))}>แต่งรูป</button>
                <button type="button" className="pill" onClick={() => void show(p, hid(p))}>{hid(p) ? "ให้แขกเห็นอีกครั้ง" : "ซ่อนจากแขก"}</button>
                {props.owner && <button type="button" className="pill" onClick={() => setAsking(p.id)}>ลบ</button>}
              </>
            )
          }
        </Viewer>
      )}
    </main>
  );
}
