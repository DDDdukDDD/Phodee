import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { inkOn, PAPERS } from "../lib/papers";
import { CLOUD_TEMPLATES, coloursOf, getCloudTemplate } from "../lib/templates";
import type { Photo } from "./api";
import type { CardStyle } from "./cardStyle";
import { CardChoices } from "./CardChoices";
import { Icon } from "./Icon";
import { TonePicker } from "./Tools";

/** Room beside the card for the tools used most. The same line is drawn in studio.css. */
const ROOM = "(min-width: 1000px) and (min-height: 600px) and (orientation: landscape)";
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

/** Frame, colour and tone beside the card, changed with one press while the photos stay in view. */
export function QuickStyle(props: {
  style: CardStyle;
  onChange: (part: Partial<CardStyle>) => void;
  picked: Photo[];
  sample?: Photo;
  examples: Array<{ src: string }>;
  accent?: string;
  logo?: string;
  onOpen: (part: "text" | "place" | "tone") => void;
}) {
  const { style, onChange, picked, sample } = props;
  const template = getCloudTemplate(style.templateId);
  const at = CLOUD_TEMPLATES.findIndex((t) => t.id === template.id);
  const step = (by: number) => onChange({ templateId: CLOUD_TEMPLATES[(at + by + CLOUD_TEMPLATES.length) % CLOUD_TEMPLATES.length].id });
  // The big card is drawn first; the small ones follow when there is time.
  const { words, crops, paper, fit, tone } = useDeferredValue(style);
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
  }, [template.id]);

  return (
    <div className="s-quick">
      <div className="s-step">
        <button type="button" aria-label="แบบก่อนหน้า" title="แบบก่อนหน้า" onClick={() => step(-1)}>
          ‹
        </button>
        <b role="status">{template.name}</b>
        <button type="button" aria-label="แบบถัดไป" title="แบบถัดไป" onClick={() => step(1)}>
          ›
        </button>
      </div>
      <div className="s-row" ref={row}>
        <CardChoices
          value={template.id}
          onChange={(templateId) => onChange({ templateId })}
          photos={photos.length ? photos : props.examples}
          look={{ paper, fit, filter: tone, branding: { title: words.title, subtitle: words.subtitle, footerText: words.footer, accent: props.accent, logoUrl: props.logo } }}
        />
      </div>
      {!template.plain && <PaperDots style={style} accent={props.accent} onChange={onChange} />}
      <div className="s-row">
        <TonePicker photo={(picked[0] || sample)?.thumbUrl || props.examples[0]?.src} value={style.tone} onChange={(t) => onChange({ tone: t })} />
      </div>
      <div className="s-more">
        {!template.plain && (
          <button type="button" className="s-pill" onClick={() => props.onOpen("text")}>
            ข้อความ
          </button>
        )}
        <button type="button" className="s-pill" disabled={!picked.length} onClick={() => props.onOpen("place")}>
          จัดรูป
        </button>
        <button type="button" className="s-pill s-only" aria-label="ปรับละเอียด" title="ปรับแสงและสีละเอียด" onClick={() => props.onOpen("tone")}>
          <Icon name="brush" />
        </button>
      </div>
    </div>
  );
}
