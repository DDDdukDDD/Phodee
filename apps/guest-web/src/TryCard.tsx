import { useEffect, useRef, useState, type ReactNode } from "react";
import { saveTried, type TriedKind } from "./lib/tried";

export interface Kind {
  id: TriedKind;
  name: string;
  title: string;
  date: string;
  colour: string;
  scene: number;
  alt: string;
}

const COLOURS = [
  ["#0F1B33", "น้ำเงินเข้ม"],
  ["#5B1220", "แดงเข้ม"],
  ["#1C2E24", "เขียวเข้ม"],
  ["#141414", "ดำ"],
] as const;
const FULL = 3;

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

/** A card to play with before signing up. What was typed is kept for the first event. */
export function TryCard(props: {
  kinds: Kind[];
  kind: Kind;
  onKind: (k: Kind) => void;
  card: (c: { photos: string[]; title: string; date: string; colour: string }) => ReactNode;
  go: (onClick: () => void) => ReactNode;
}) {
  const { kind } = props;
  const samples = [1, 2, 3, 4].map((n) => `/landing/${kind.id}-${n}.jpg`);
  const [name, setName] = useState("");
  const [colour, setColour] = useState("");
  const [own, setOwn] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const opened = useRef<string[]>([]);
  useEffect(() => () => opened.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // Sample photos belong to one kind of event; the visitor's own stay whichever kind is chosen.
  const all = [...own, ...samples];
  const chosen = picked.filter((p) => all.includes(p));
  const shown = [...chosen, ...all.filter((p) => !chosen.includes(p))].slice(0, FULL);

  const tap = (src: string) => setPicked(shown.includes(src) ? [...shown.filter((x) => x !== src), src] : [...shown, src].slice(-FULL));
  const add = async (files: File[]) => {
    const urls = await Promise.all(files.slice(0, FULL).map(openPhoto));
    const good = urls.filter((u): u is string => Boolean(u));
    setProblem(good.length < urls.length ? "เปิดบางรูปไม่ได้ ลองใช้รูป JPG หรือ PNG" : "");
    if (!good.length) return;
    opened.current.push(...good);
    setOwn((old) => [...good, ...old].slice(0, FULL));
    setPicked([...good, ...shown.filter((x) => !good.includes(x))].slice(0, FULL));
  };

  return (
    <section id="make" className="lp-make lp-rise">
      <div className="lp-wrap lp-two">
        <div>
          <h2>ลองทำการ์ดของคุณ</h2>
          <p className="lp-sub">
            <span>ยังไม่ต้องสมัคร</span> <span>แตะแล้วดูการ์ดเปลี่ยนได้เลย</span>
          </p>
          <label className="lp-name">
            ชื่อบนการ์ด
            <input id="try-name" maxLength={24} autoComplete="off" placeholder={kind.title} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="lp-kinds" role="group" aria-label="ประเภทงาน">
            {props.kinds.map((k) => (
              <button key={k.id} type="button" aria-pressed={k === kind} onClick={() => props.onKind(k)}>
                {k.name}
              </button>
            ))}
          </div>
          <div className="lp-pics" role="group" aria-label="รูปบนการ์ด">
            {all.map((src, i) => {
              const at = shown.indexOf(src);
              return (
                <button key={src} type="button" aria-pressed={at >= 0} aria-label={`รูปที่ ${i + 1}${at >= 0 ? ` อยู่ช่องที่ ${at + 1}` : ""}`} onClick={() => tap(src)}>
                  <img src={src} alt="" />
                  {at >= 0 && <b>{at + 1}</b>}
                </button>
              );
            })}
            <label className="lp-own">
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
              <i aria-hidden="true">+</i>
              เพิ่มรูป
            </label>
          </div>
          <p className="lp-note" role="status">
            {problem || "รูปของคุณอยู่ในเครื่องนี้ ไม่ถูกส่งขึ้นเว็บ"}
          </p>
          <div className="lp-dots" role="group" aria-label="สีของการ์ด">
            {COLOURS.map(([hex, label]) => (
              <button key={hex} type="button" aria-label={label} title={label} aria-pressed={(colour || kind.colour) === hex} onClick={() => setColour(hex)}>
                <i style={{ background: hex }} />
              </button>
            ))}
          </div>
        </div>
        <div className="lp-made">
          {props.card({ photos: shown, title: name.trim() || kind.title, date: kind.date, colour: colour || kind.colour })}
          {props.go(() => saveTried({ name: name.trim(), kind: kind.id }))}
          <p className="lp-note">ขั้นต่อไปใช้แค่อีเมล · ลองฟรี 50 รูป</p>
        </div>
      </div>
    </section>
  );
}
