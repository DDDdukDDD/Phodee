import { useMemo, useState } from "react";
import { DEFAULT_CROP } from "../../../../packages/shared/src/crop";
import { inkOn, PAPERS } from "../lib/papers";
import { coloursOf, getCloudTemplate } from "../lib/templates";
import type { Photo } from "./api";
import type { CardStyle, Words } from "./cardStyle";
import { CardChoices } from "./CardChoices";
import { Icon } from "./Icon";
import { Slider } from "./Slider";
import { TonePicker } from "./Tools";

const SLIDERS = [
  ["brightness", "ความสว่าง", 30],
  ["contrast", "คอนทราสต์", 30],
  ["warmth", "โทนอุ่น", 30],
  ["saturation", "ความสดสี", 50],
  ["softGlow", "ความนุ่ม", 40],
  ["skin", "ผิวเนียน", 100],
] as const;
const AXES = [
  ["zoom", "ซูม", 1, 2.2],
  ["offsetX", "ซ้าย ขวา", -1, 1],
  ["offsetY", "บน ล่าง", -1, 1],
] as const;
const TABS = [
  ["frame", "แบบและสีพื้น"],
  ["tone", "โทนรูป"],
  ["text", "ข้อความ"],
  ["place", "จัดรูป"],
] as const;

/** The card's own screen: frame, colour, words, and which part of each photo shows. */
export function StyleTools(props: {
  /** Which part opens first. */
  start: "frame" | "text";
  style: CardStyle;
  onChange: (part: Partial<CardStyle>) => void;
  /** Photos on the card, in order; and one to show colours on when none is chosen. */
  picked: Photo[];
  sample?: Photo;
  /** Example photos, until the event has its own. */
  examples: Array<{ src: string }>;
  accent?: string;
  logo?: string;
  /** Held down: the card shows the photo as it was taken. */
  onCompare: (on: boolean) => void;
  history: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
  onReset: () => void;
  onDone: () => void;
}) {
  const { style, onChange, picked, history } = props;
  const { lab, words, crops } = style;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(props.start);
  const [cropping, setCropping] = useState("");
  const template = getCloudTemplate(style.templateId);
  const plain = Boolean(template.plain);
  const own = coloursOf(template, "", props.accent).paper;
  const custom = Boolean(style.paper) && !PAPERS.some(([hex]) => hex === style.paper);
  const target = picked.find((p) => p.id === cropping) || picked[0];
  const at = (target && crops[target.id]) || DEFAULT_CROP;

  const cardPhotos = useMemo(
    () => (picked.length ? picked : props.sample ? [props.sample] : []).map((p) => ({ src: p.thumbUrl, at: crops[p.id], width: p.width, height: p.height })),
    [picked, props.sample, crops]
  );
  const word = (key: keyof Words, max: number) => ({
    id: `card-${key}`,
    value: words[key],
    maxLength: max,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ words: { ...words, [key]: e.target.value } }),
  });
  const release = () => props.onCompare(false);

  return (
    <section className="s-style" aria-label="แต่งการ์ด">
      <div className="s-style-head">
        <h1>แต่งการ์ด</h1>
        <p className="mute">แบบ สีพื้น และข้อความ ตั้งครั้งเดียว ใช้กับทุกใบต่อจากนี้</p>
      </div>
      <div className="s-tabs" role="group" aria-label="แต่งส่วนไหน">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="s-style-body">
        {tab === "frame" && !plain && (
          <div className="s-paper" role="group" aria-label="สีพื้นการ์ด">
            <b>สีพื้นการ์ด</b>
            <div className="dots">
              <button type="button" className="own" aria-pressed={!style.paper} style={{ background: own, color: inkOn(own) }} onClick={() => onChange({ paper: "" })}>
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
          </div>
        )}
        {tab === "frame" && (
          <CardChoices
            value={template.id}
            onChange={(templateId) => onChange({ templateId })}
            photos={cardPhotos.length ? cardPhotos : props.examples}
            look={{
              paper: style.paper,
              fit: style.fit,
              filter: style.tone,
              branding: { title: words.title, subtitle: words.subtitle, footerText: words.footer, accent: props.accent, logoUrl: props.logo },
            }}
          />
        )}
        {tab === "tone" && (
          <>
            <TonePicker photo={(picked[0] || props.sample)?.thumbUrl} value={style.tone} onChange={(tone) => onChange({ tone })} />
            <details open={SLIDERS.some(([k]) => lab[k]) || undefined}>
              <summary>
                <Icon name="plus" />
                ปรับละเอียด
              </summary>
              <div className="s-sliders">
                {SLIDERS.map(([key, label, max]) => (
                  <Slider
                    key={key}
                    id={`lab-${key}`}
                    label={label}
                    min={key === "softGlow" || key === "skin" ? 0 : -max}
                    max={max}
                    step={key === "skin" ? 10 : 1}
                    rest={0}
                    value={lab[key]}
                    onChange={(v) => onChange({ lab: { ...lab, [key]: v } })}
                  />
                ))}
              </div>
            </details>
            {picked.length > 0 && (
              <button
                type="button"
                className="txt hold"
                onPointerDown={() => props.onCompare(true)}
                onPointerUp={release}
                onPointerLeave={release}
                onPointerCancel={release}
                onContextMenu={(e) => e.preventDefault()}
              >
                กดค้างดูก่อนปรับ
              </button>
            )}
          </>
        )}
        {tab === "text" &&
          (plain ? (
            <p className="mute">แบบไม่มีกรอบจะไม่มีข้อความบนรูป ชื่องานยังอยู่บนหน้าที่เปิดจาก QR</p>
          ) : (
            <div className="s-fields">
              <label className="field">
                ชื่อบนการ์ด
                <input {...word("title", 80)} placeholder="เว้นว่างได้" />
              </label>
              <label className="field">
                วันที่
                <input {...word("subtitle", 80)} />
              </label>
              <label className="field">
                ข้อความขอบคุณ
                <input {...word("footer", 100)} placeholder="เช่น ขอบคุณที่มาร่วมงาน" />
              </label>
            </div>
          ))}
        {tab === "place" &&
          (!target ? (
            <p className="mute">เลือกรูปก่อน แล้วกลับมาจัดตำแหน่งที่นี่</p>
          ) : (
            <div className="s-fields">
              {plain ? (
                <p className="mute">รูปเต็มใบ ซูมเพื่อตัดขอบได้</p>
              ) : (
                <div className="s-tabs" role="group" aria-label="การวางรูป">
                  <button type="button" aria-pressed={style.fit === "cover"} onClick={() => onChange({ fit: "cover" })}>
                    เต็มกรอบ
                  </button>
                  <button type="button" aria-pressed={style.fit === "contain"} onClick={() => onChange({ fit: "contain" })}>
                    เห็นครบทั้งรูป
                  </button>
                </div>
              )}
              {(plain || style.fit === "cover") && (
                <>
                  {picked.length > 1 && (
                    <div className="s-slots" role="group" aria-label="รูปที่จะเลื่อน">
                      {picked.map((p, i) => (
                        <button key={p.id} type="button" aria-label={`เลื่อนรูปที่ ${i + 1}`} aria-pressed={p.id === target.id} onClick={() => setCropping(p.id)}>
                          <img src={p.thumbUrl} alt="" />
                        </button>
                      ))}
                    </div>
                  )}
                  <div>
                    {AXES.map(([key, label, min, max]) => (
                      <Slider
                        key={key}
                        id={`crop-${key}`}
                        label={label}
                        min={min}
                        max={max}
                        step={0.05}
                        rest={DEFAULT_CROP[key]}
                        value={at[key]}
                        text={key === "zoom" ? `${at.zoom.toFixed(1)}×` : ""}
                        onChange={(v) => onChange({ crops: { ...crops, [target.id]: { ...at, [key]: v } } })}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
      </div>
      <div className="s-style-foot">
        <button type="button" className="s-pill" disabled={!history.canUndo} title="Ctrl+Z" onClick={history.undo}>
          <Icon name="back" />
          ย้อนกลับ
        </button>
        {history.canRedo && (
          <button type="button" className="s-pill" title="Ctrl+Shift+Z" onClick={history.redo}>
            ทำซ้ำ
          </button>
        )}
        <button type="button" className="s-pill" onClick={props.onReset}>
          คืนค่าเดิม
        </button>
        <button type="button" className="s-done" onClick={props.onDone}>
          เสร็จ
        </button>
      </div>
    </section>
  );
}

