import { useEffect, useRef, useState, type ReactNode } from "react";
import { CardCanvas } from "./CardCanvas";
import { PAPERS } from "./lib/papers";
import { getCloudTemplate } from "./lib/templates";
import { useOffer } from "./lib/useOffer";
import { saveTried, type TriedKind } from "./lib/tried";

export interface Kind {
  id: TriedKind;
  name: string;
  title: string;
  date: string;
  colour: string;
  /** How this kind's card looks until the visitor chooses. */
  look: { style: string; paper: string };
}

/** Some of the Studio's cards, as different from each other as they come. */
const STYLES = [
  ["arch-strip", "ซุ้มโค้ง"],
  ["film-strip", "ฟิล์ม"],
  ["pop-strip", "ป๊อป"],
  ["scrap-strip", "สมุดภาพ"],
  ["garden-strip", "ดอกไม้"],
  ["floral-card", "ซุ้มดอกไม้"],
  ["cover-card", "นิตยสาร"],
  ["mosaic-card", "รวมภาพ"],
  ["polaroid-card", "รูปเดี่ยว"],
  ["ticket-wide", "ตั๋วงาน"],
].map(([id, name]) => ({ name, template: getCloudTemplate(id) }));
const MOST = 4;

/** Opens in this browser only: the photo is never sent anywhere. */
async function openPhoto(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    return url;
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

const SAMPLE_CARD = "/p/sample";

/** One ready-made card to open as a guest would. It does not follow the design chosen here. */
function ScanMe() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // openExternalBrowser: LINE's own scanner would otherwise keep the page inside LINE, where saving fails.
    const link = `${window.location.origin}${SAMPLE_CARD}?openExternalBrowser=1`;
    void import("qrcode").then(({ default: QRCode }) => {
      if (canvas.current) void QRCode.toCanvas(canvas.current, link, { width: 400, margin: 2, color: { dark: "#0B1B2B", light: "#FFFFFF" } });
    });
  }, []);
  return (
    <div className="lp-scan">
      <canvas ref={canvas} role="img" aria-label="QR เปิดการ์ดตัวอย่าง" />
      <p>
        <b>
          <span>สแกนดู</span>หน้าที่แขกจะเห็น
        </b>
        <a href={SAMPLE_CARD}>เปิดการ์ดตัวอย่าง</a>
      </p>
    </div>
  );
}

/** A card to play with before signing up. What was chosen is kept for the first event. */
export function TryCard(props: { kind: Kind; /** Already has a Studio, which keeps its own designs. */ inside: boolean; go: (onClick: () => void) => ReactNode }) {
  const { kind } = props;
  const offer = useOffer();
  const [name, setName] = useState("");
  const [style, setStyle] = useState("");
  const [colour, setColour] = useState<string | null>(null);
  const [own, setOwn] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const opened = useRef<string[]>([]);
  useEffect(() => () => opened.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const template = getCloudTemplate(style || kind.look.style);
  const paper = colour ?? kind.look.paper;
  const keep = () => saveTried({ name: name.trim(), kind: kind.id, templateId: template.id, paper });
  // Kept from the first change on, so it follows whichever button on the page leads to signing in.
  const touched = useRef(false);
  useEffect(() => {
    if (touched.current) keep();
    touched.current = true;
  }, [name, kind.id, template.id, paper]);
  // The picture above already shows the first sample, so the card starts on the next one.
  const samples = [2, 3, 4, 1].map((n) => `/landing/${kind.id}-${n}.jpg`);
  const card = {
    photoUrls: [...own, ...samples].slice(0, MOST),
    paper,
    branding: { title: name.trim() || kind.title, subtitle: kind.date, footerText: "ขอบคุณที่มาร่วมงาน" },
  };

  const add = async (files: File[]) => {
    const urls = await Promise.all(files.slice(0, MOST).map(openPhoto));
    const good = urls.filter((u): u is string => Boolean(u));
    setProblem(good.length < urls.length ? "เปิดบางรูปไม่ได้ ลองใช้รูป JPG หรือ PNG" : "");
    if (!good.length) return;
    opened.current.push(...good);
    setOwn(good);
  };

  return (
      <div className="lp-two">
        <div>
          <div className="lp-make-head">
            <h3>เลือกแบบการ์ดที่ชอบ</h3>
            <p className="lp-sub">
              <span>แตะแล้วเห็นการ์ดเปลี่ยนทันที</span>
            </p>
          </div>
          <div className="lp-styles" role="group" aria-label="แบบการ์ด">
            {STYLES.map((s) => (
              <button key={s.template.id} type="button" aria-pressed={s.template === template} onClick={() => setStyle(s.template.id)}>
                <span aria-hidden="true">
                  <CardCanvas {...card} template={s.template} height={112} />
                </span>
                {s.name}
              </button>
            ))}
          </div>
          <div className="lp-dots" role="group" aria-label="สีพื้นการ์ด">
            <button type="button" aria-label="สีเดิมของแบบนี้" title="สีเดิมของแบบนี้" aria-pressed={!paper} onClick={() => setColour("")}>
              <i style={{ background: template.paper }} />
            </button>
            {PAPERS.slice(0, 5).map(([hex, label]) => (
              <button key={hex} type="button" aria-label={label} title={label} aria-pressed={paper === hex} onClick={() => setColour(hex)}>
                <i style={{ background: hex }} />
              </button>
            ))}
          </div>
          <label className="lp-name">
            ชื่อบนการ์ด
            <input id="try-name" maxLength={24} autoComplete="off" placeholder={kind.title} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="lp-own">
            <label>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = [...(e.target.files || [])];
                  e.target.value = "";
                  void add(files);
                }}
              />
              {own.length ? "เปลี่ยนรูป" : "ใช้รูปของฉัน"}
            </label>
            {own.length > 0 && (
              <button type="button" onClick={() => setOwn([])}>
                กลับไปใช้รูปตัวอย่าง
              </button>
            )}
            <span role="status">{problem || "รูปอยู่ในเครื่องนี้ ไม่ถูกส่งขึ้นเว็บ"}</span>
          </div>
          <ScanMe />
        </div>
        <div className="lp-made">
          <div className="lp-stage">
            <CardCanvas {...card} template={template} height={690} />
          </div>
          {props.go(keep)}
          {!props.inside && (
            <p className="lp-note">
              <span>แบบ สี และชื่อที่เลือกไว้ตามไปด้วย{own.length > 0 && " ส่วนรูปเลือกใหม่อีกครั้ง"}</span>{" "}
              <span>ใช้แค่อีเมล · {offer.firstFree ? `งานแรกฟรี ${offer.firstPhotos} รูป` : `ลองฟรี ${offer.trialPhotos} รูป`}</span>
            </p>
          )}
        </div>
      </div>
  );
}
