import { useEffect, useState, type ReactNode } from "react";
import { AddPhotos, handheld } from "../AddPhotos";
import type { Duty, Photo, Printer, Role, StudioEvent, useLiveList } from "../api";
import type { CameraFolder } from "../CameraFolder";
import type { CardStyle } from "../cardStyle";
import type { Sent } from "../QrScreen";
import type { Uploads } from "../useUpload";
import { WorkPane, type Look } from "../WorkPane";
import { Net, SendBar } from "./Side";
import { count, isLegacy, type Work } from "./work";
import { dutiesOf, num } from "./words";

export type Source = "new" | "backdrop" | "roam" | "file";
const NAMES: Record<Source, string> = { new: "ถ่ายใหม่", backdrop: "Backdrop", roam: "บรรยากาศ", file: "จากเครื่อง" };
export const SOURCE_QUERY: Record<Source, string> = { new: "duty=booth", backdrop: "duty=backdrop&state=out", roam: "duty=roam&state=out", file: "duty=device" };

export function sourcesOf(event: StudioEvent, member: boolean): Source[] {
  if (isLegacy(event)) return ["new"];
  const has = dutiesOf(event);
  return ["new", ...(member ? [] : (["backdrop", "roam"] as const).filter((d) => has.includes(d))), "file"];
}
export const sourceCount = (work: Work | null, s: Source, event: StudioEvent) =>
  isLegacy(event) ? event.photoCount || 0 : s === "new" ? count(work, { duty: "booth" }) : s === "file" ? count(work, { duty: "device" }) : count(work, { duty: s as Duty, state: "out" });

/** Making cards: photos from the source chosen on the left, the card on the right. The card itself is the same screen as before. */
export function Booth(props: {
  event: StudioEvent;
  role: Role;
  member: boolean;
  photos: ReturnType<typeof useLiveList<Photo>>;
  work: Work | null;
  source: Source;
  onSource: (s: Source) => void;
  printer: Printer;
  camera: CameraFolder;
  uploads: Uploads;
  active: boolean;
  away: ReactNode;
  onSent: (s: Sent, look: CardStyle) => void;
  onAuto: (s: "off" | "waiting" | "ready") => void;
  onEventChanged: () => Promise<void>;
  go: (page: string) => void;
  onConnect: () => void;
  onPlans?: () => void;
  notify: (m: string) => void;
}) {
  const { event, source, photos, work, uploads } = props;
  const [look, setLook] = useState<Look>({ q: "", oldest: false });
  const list = sourcesOf(event, props.member);
  const hand = handheld();
  const waiting = count(work, { duty: "roam", state: "wait" });
  useEffect(() => {
    if (!list.includes(source)) props.onSource("new");
  }, [source, event.id]);
  const bar = (auto: boolean) => (
    <div className="fl flin">
      <div className="wb">
        {list.length > 1 && !auto ? (
          <div className="pp sr1" role="group" aria-label="เลือกรูปจาก">
            {list.map((s) => (
              <button key={s} type="button" aria-pressed={s === source} onClick={() => props.onSource(s)}>
                {NAMES[s]} <span>{num(sourceCount(work, s, event))}</span>
              </button>
            ))}
          </div>
        ) : (
          <b>{auto ? "ทำการ์ดอัตโนมัติจากรูปใหม่" : `${num(photos.total)} รูป`}</b>
        )}
        <Net camera={props.camera} uploads={uploads} offline={photos.offline} />
      </div>
      {(source === "file" || hand || !["idle", "done"].includes(uploads.q.state) || uploads.q.bad > 0) && (
        <div className="ub">
          {source === "file" && !auto ? (
            <AddPhotos uploads={{ fromInput: uploads.box("device") }} className="go">เลือกรูปจากเครื่อง</AddPhotos>
          ) : (
            hand && (
              <>
                <AddPhotos uploads={{ fromInput: uploads.box("booth") }} camera className="go">ถ่ายรูป</AddPhotos>
                <AddPhotos uploads={{ fromInput: uploads.box("booth") }} className="pill">แกลเลอรี</AddPhotos>
              </>
            )
          )}
          <div className="up"><SendBar uploads={uploads} idle={source === "file" ? "ใช้ทำการ์ดเท่านั้น ไม่เข้าอัลบั้มแขก" : undefined} /></div>
        </div>
      )}
    </div>
  );
  const empty = (
    <div className="fl flin mt1">
      {source === "new" && props.away ? (
        props.away
      ) : (
        <>
          <p>{source === "file" ? "ยังไม่มีรูปจากเครื่อง" : source === "roam" ? "ยังไม่มีรูปที่ปล่อยแล้ว" : source === "backdrop" ? "ยังไม่มีรูปจาก Backdrop" : props.camera.on ? "รูปแรกจะขึ้นตรงนี้ ถ่ายได้เลย" : hand ? "ถ่ายรูปแล้วจะขึ้นตรงนี้" : "ต่อกล้องแล้วถ่าย รูปจะขึ้นตรงนี้เอง"}</p>
          {source === "roam" && waiting > 0 && <button type="button" className="pill" onClick={() => props.go("roam")}>มี {num(waiting)} รูปรอคัด</button>}
          {source === "new" && !props.camera.on && !hand && <button type="button" className="go" onClick={props.onConnect}>ต่อกล้อง</button>}
        </>
      )}
    </div>
  );
  return (
    <WorkPane
      key={event.id}
      event={event}
      role={props.role}
      photos={photos}
      total={event.photoCount || photos.total}
      zone=""
      onZone={() => {}}
      look={look}
      onLook={setLook}
      printer={props.printer}
      camera={props.camera}
      uploads={uploads}
      active={props.active}
      notify={props.notify}
      onAuto={props.onAuto}
      onSent={props.onSent}
      onEventChanged={props.onEventChanged}
      onSetup={props.onConnect}
      onPlans={props.onPlans}
      bar={bar}
      empty={empty}
      autoOk={source === "new"}
      onNeedNew={() => props.onSource("new")}
    />
  );
}
