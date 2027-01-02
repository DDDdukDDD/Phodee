import { useEffect, useRef, useState } from "react";
import type { Face } from "./faces/engine";
import { makeReader, type Reader } from "./faces/reader";
import { type Hit, KEEP_DAYS, packFace, sortHits } from "./lib/faces";
import "./face-search.css";

export type Found = ReturnType<typeof sortHits>;

async function ask(eventId: string, faces: string[], off = false) {
  const hits: Hit[] = [];
  let sum: number[] | null = null;
  for (let after = ""; ; ) {
    const r = await fetch(`/api/public/faces/${encodeURIComponent(eventId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ faces, after, off }) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) throw new Error(d?.error || "ค้นหาไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง");
    hits.push(...(d.hits || []));
    if (d.sum) sum = sum ? sum.map((x, i) => x + d.sum[i]) : d.sum;
    if (!d.next) break;
    after = d.next;
  }
  return { hits, sum };
}
/** Looks once with the selfie, then once more with the middle of its clear finds. */
export async function findMe(eventId: string, face: string): Promise<Found> {
  const one = await ask(eventId, [face]);
  return sortHits(one.hits, one.sum ? (await ask(eventId, [packFace(one.sum)])).hits : []);
}

/** The face cut out of the selfie, so the guest can say which one is theirs. */
function Crop({ pic, face }: { pic: ImageBitmap; face: Face }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const side = Math.max(face.w * pic.width, face.h * pic.height) * 1.5;
    const x = (face.x + face.w / 2) * pic.width - side / 2;
    const y = (face.y + face.h / 2) * pic.height - side / 2;
    ref.current?.getContext("2d")?.drawImage(pic, x, y, side, side, 0, 0, 176, 176);
  }, [pic, face]);
  return <canvas ref={ref} width={176} height={176} />;
}

export function FaceSearch(props: { eventId: string; onFound: (f: Found, face: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const reader = useRef<Reader | null>(null);
  const [off, setOff] = useState(false);
  const [part, setPart] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [many, setMany] = useState<{ pic: ImageBitmap; faces: Face[] } | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    if (!ref.current?.open) ref.current?.showModal();
    // The program only, no picture yet: it is large, so it starts coming while the guest reads.
    reader.current = makeReader(setPart, true);
    reader.current.ready().catch(() => {});
    return () => {
      gone.current = true;
      reader.current?.close();
    };
  }, []);

  const use = async (face: Face) => {
    setMany(null);
    setError("");
    setBusy(off ? "กำลังเอาออก" : "กำลังค้นหา");
    try {
      const code = packFace(face.v);
      if (off) {
        await ask(props.eventId, [code], true);
        setDone(true);
      } else {
        const found = await findMe(props.eventId, code);
        if (!gone.current) props.onFound(found, code);
      }
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy("");
  };
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setMany(null);
    setBusy("กำลังอ่านรูป");
    try {
      const faces = (await reader.current!.read(file, 1600)).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 8);
      if (gone.current) return;
      if (!faces.length) {
        setBusy("");
        return setError("ไม่เห็นใบหน้าในรูปนี้ ลองถ่ายหน้าตรง ในที่สว่าง ไม่ใส่แว่นดำ");
      }
      if (faces.length === 1) return void (await use(faces[0]));
      setMany({ pic: await createImageBitmap(file), faces });
      setBusy("");
    } catch (err) {
      setBusy("");
      setError(/fetch|network|load|worker/i.test(String(err)) ? "เตรียมตัวค้นหาไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง" : "เปิดรูปนี้ไม่ได้ ลองรูปอื่น");
    }
  };
  const turn = (to: boolean) => (setOff(to), setError(""), setMany(null));
  const file = (label: string, first: boolean) => (
    <label className={first ? "fs-go" : "fs-alt"}>
      {label}
      <input type="file" accept="image/jpeg,image/png,image/webp" {...(first && { capture: "user" as const })} disabled={Boolean(busy)} onChange={(e) => void pick(e)} />
    </label>
  );
  return (
    <dialog ref={ref} className="fs" aria-label={off ? "ไม่ให้ค้นหาหน้าของฉัน" : "ค้นหารูปของฉัน"} onClose={props.onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div>
        {done ? (
          <>
            <h2>เอาออกแล้ว</h2>
            <p>ต่อจากนี้จะไม่มีใครค้นหาคุณด้วยใบหน้าได้ในงานนี้ รวมถึงรูปที่ถ่ายใหม่</p>
            <p className="fs-s">รูปยังอยู่ในอัลบั้ม ถ้าอยากให้เอารูปออก บอกช่างภาพได้เลย</p>
          </>
        ) : many ? (
          <>
            <h2>คนไหนคือคุณ</h2>
            <div className="fs-who">
              {many.faces.map((f, i) => (
                <button key={i} type="button" aria-label={`คนที่ ${i + 1}`} onClick={() => void use(f)}>
                  <Crop pic={many.pic} face={f} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <h2>{off ? "ไม่ให้ค้นหาหน้าของฉัน" : "ค้นหารูปของฉัน"}</h2>
            <p>{off ? "ถ่ายหน้าคุณ 1 รูป ให้ระบบรู้ว่าหน้าไหน แล้วเราจะเอาออกจากการค้นหาของงานนี้" : "ถ่ายหน้าคุณ 1 รูป แล้วดูรูปในงานที่มีคุณ"}</p>
            <ul>
              <li>รูปที่ถ่ายอยู่ในเครื่องคุณ ไม่ถูกส่งออกไป</li>
              <li>{off ? "เราเก็บเฉพาะตัวเลขแทนใบหน้า ไว้กันไม่ให้ค้นเจอ" : "ส่งเฉพาะตัวเลขแทนใบหน้าไปเทียบ ใช้แล้วไม่เก็บ"}</li>
              <li>ตัวเลขของงานนี้ลบเองใน {KEEP_DAYS} วันหลังรูปสุดท้าย</li>
              <li>ใช้กับหน้าของคุณเอง หรือเด็กที่คุณดูแล</li>
            </ul>
            {file("ยินยอม และถ่ายหน้าฉัน", true)}
            {file("ยินยอม และเลือกรูปที่มี", false)}
          </>
        )}
        <p className={error ? "fs-e" : "fs-n"} role="status">
          {error || (busy && part < 1 ? `กำลังเตรียม ${Math.round(part * 100)}%` : busy)}
        </p>
        <div className="fs-end">
          {!done && !busy && <button type="button" onClick={() => turn(!off)}>{off ? "กลับไปค้นหารูป" : "ไม่อยากให้ใครค้นหาหน้าฉัน"}</button>}
          <button type="button" onClick={() => ref.current?.close()}>ปิด</button>
        </div>
      </div>
    </dialog>
  );
}
