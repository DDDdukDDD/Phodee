import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { inkOn, PAPERS } from "../lib/papers";
import { CLOUD_TEMPLATES, coloursOf, getCloudTemplate, type CloudTemplate } from "../lib/templates";
import type { Photo } from "./api";
import type { CardStyle } from "./cardStyle";
import { CardChoices } from "./CardChoices";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { isPlain } from "../lib/develop";
import { TonePicker } from "./Tools";

/** Room beside the card for the tools used most: a wide screen, or a tablet held upright. The same line is drawn in studio.css. */
const ROOM = "(min-width: 1000px) and (min-height: 600px) and (orientation: landscape), (min-width: 700px) and (min-height: 900px) and (orientation: portrait)";
export function useRoomBeside() {
  const [room, setRoom] = useState(() => window.matchMedia(ROOM).matches);
  useEffect(() => {
    const m = window.matchMedia(ROOM);
    const on = () => setRoom(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return room;
}

export function PaperDots({ style, accent, onChange }: { style: CardStyle; accent?: string; onChange: (part: Partial<CardStyle>) => void }) {
  const own = coloursOf(getCloudTemplate(style.templateId), "", accent).paper;
  const custom = Boolean(style.paper) && !PAPERS.some(([hex]) => hex === style.paper);
  return (
    <div className="dots" role="group" aria-label="สีพื้นการ์ด">
      <button type="button" className="own" title="สีเดิมของแบบนี้" aria-pressed={!style.paper} style={{ background: own, color: inkOn(own) }} onClick={() => onChange({ paper: "" })}>
        สีเดิม
      </button>
      {PAPERS.map(([hex, name]) => (
        <button key={hex} type="button" aria-label={name} title={name} aria-pressed={style.paper === hex} style={{ background: hex }} onClick={() => onChange({ paper: hex })} />
      ))}
      <label className="pick" aria-pressed={custom} title="เลือกสีเอง เช่น สีของงานหรือสีบริษัท">
        <input id="card-paper" type="color" aria-label="เลือกสีพื้นเอง" value={style.paper || own} onChange={(e) => onChange({ paper: e.target.value })} />
        <span style={{ background: custom ? style.paper : undefined }}>{custom ? "" : "สีอื่น"}</span>
      </label>
    </div>
  );
}

const KINDS = [
  ["frame", "แบบ"],
  ["paper", "สีพื้น"],
  ["tone", "โทนรูป"],
] as const;
type Kind = (typeof KINDS)[number][0];
const SHAPES: [string, (t: CloudTemplate) => boolean][] = [
  ["แถบยาว", (t) => !t.plain && t.height > t.width * 2],
  ["แนวตั้ง 4×6", (t) => !t.plain && t.height > t.width && t.height <= t.width * 2],
  ["แนวนอน 6×4 และไม่มีกรอบ", (t) => Boolean(t.plain) || t.width >= t.height],
];
/** Kept while the screen is turned or automatic mode puts the tools away. */
let lastKind: Kind = "frame";

/** A tone takes the place of a look file; the other settings stay. */
export const withTone = (style: CardStyle, tone: CardStyle["tone"]): Partial<CardStyle> => {
  const fine = style.fine && { ...style.fine, lut: "" };
  return { tone, fine: fine && isPlain(fine) ? null : fine };
};
export function FineButton({ style, onClick }: { style: CardStyle; onClick: () => void }) {
  return (
    <button type="button" className="s-pill s-fine" aria-haspopup="dialog" onClick={onClick}>
      ปรับละเอียด
      {(style.fine || style.lab.skin > 0 || style.lab.softGlow > 0) && <i role="img" aria-label="ปรับแล้ว" />}
    </button>
  );
}

/** Frame, colour and tone beside the card. One kind is open at a time, in a space of one height, so nothing crowds or jumps. */
export function QuickStyle(props: {
  style: CardStyle;
  onChange: (part: Partial<CardStyle>) => void;
  picked: Photo[];
  sample?: Photo;
  examples: Array<{ src: string }>;
  accent?: string;
  logo?: string;
  onOpen: (part: "text" | "place") => void;
  onFine: () => void;
  /** Left out while there is nothing to take back. */
  onUndo?: () => void;
}) {
  const [picking, setPicking] = useState<Kind>(lastKind);
  const { style, onChange, picked, sample } = props;
  const template = getCloudTemplate(style.templateId);
  const at = CLOUD_TEMPLATES.findIndex((t) => t.id === template.id);
  const step = (by: number) => onChange({ templateId: CLOUD_TEMPLATES[(at + by + CLOUD_TEMPLATES.length) % CLOUD_TEMPLATES.length].id });
  // The big card is drawn first; the small ones follow when there is time.
  const { words, crops, paper, fit, tone, fine } = useDeferredValue(style);
  const shots = useDeferredValue(picked);
  const photos = useMemo(
    () => (shots.length ? shots : sample ? [sample] : []).map((p) => ({ src: p.thumbUrl, at: crops[p.id], width: p.width, height: p.height })),
    [shots, sample, crops]
  );
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = row.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [template.id, picking]);
  const [all, setAll] = useState(false);
  const choices = {
    value: template.id,
    photos: photos.length ? photos : props.examples,
    look: { paper, fit, filter: tone, fine, branding: { title: words.title, subtitle: words.subtitle, footerText: words.footer, accent: props.accent, logoUrl: props.logo } },
  };
  const kinds = KINDS.filter(([k]) => k !== "paper" || !template.plain);
  const kind = kinds.some(([k]) => k === picking) ? picking : "frame";

  return (
    <div className="s-quick">
      <div className="s-kinds" role="group" aria-label="แต่งการ์ด">
        {kinds.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setPicking((lastKind = k))}>
            {label}
          </button>
        ))}
      </div>
      <div className="s-kind">
        {kind === "frame" && (
          <>
            <div className="s-step">
              <button type="button" aria-label="แบบก่อนหน้า" title="แบบก่อนหน้า" onClick={() => step(-1)}>
                ‹
              </button>
              <button type="button" className="s-all" aria-haspopup="dialog" onClick={() => setAll(true)}>
                <b role="status">{template.name}</b>
                <span>ดูทั้ง {CLOUD_TEMPLATES.length} แบบ</span>
              </button>
              <button type="button" aria-label="แบบถัดไป" title="แบบถัดไป" onClick={() => step(1)}>
                ›
              </button>
            </div>
            <div className="s-row" ref={row}>
              <CardChoices {...choices} height={240} onChange={(templateId) => onChange({ templateId })} />
            </div>
          </>
        )}
        {kind === "paper" && <PaperDots style={style} accent={props.accent} onChange={onChange} />}
        {kind === "tone" && <TonePicker photo={(picked[0] || sample)?.thumbUrl || props.examples[0]?.src} value={style.fine?.lut ? "" : style.tone} onChange={(t) => onChange(withTone(style, t))} />}
      </div>
      {all && (
        <Dialog title="เลือกแบบการ์ด" onClose={() => setAll(false)}>
          <div className="s-every">
            {SHAPES.map(([name, only]) => (
              <section key={name}>
                <h3>{name}</h3>
                <CardChoices
                  {...choices}
                  only={only}
                  height={280}
                  onChange={(templateId) => {
                    onChange({ templateId });
                    setAll(false);
                  }}
                />
              </section>
            ))}
          </div>
        </Dialog>
      )}
      <div className="s-more">
        {kind === "tone" && <FineButton style={style} onClick={props.onFine} />}
        {!template.plain && (
          <button type="button" className="s-pill" onClick={() => props.onOpen("text")}>
            ข้อความ
          </button>
        )}
        <button type="button" className="s-pill" disabled={!picked.length} onClick={() => props.onOpen("place")}>
          จัดรูป
        </button>
        <button type="button" className="s-pill s-only" aria-label="ย้อนกลับ" title="ย้อนกลับ (Ctrl+Z)" disabled={!props.onUndo} onClick={props.onUndo}>
          <Icon name="back" />
        </button>
      </div>
    </div>
  );
}
