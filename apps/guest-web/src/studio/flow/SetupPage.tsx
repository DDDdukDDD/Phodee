import { useEffect, useRef, useState } from "react";
import { forgetTried, readTried } from "../../lib/tried";
import { drawMark, MARKS, markFile, type MarkId } from "../../lib/marks";
import { api, ApiError } from "../api";
import { keepStyle, ownStyle } from "../cardStyle";
import { Letter } from "./parts";
import { large, small } from "./words";

export interface Studio {
  name: string;
  photographer: string;
  phone: string;
  lineId: string;
  contactOn: boolean;
}
const EMPTY: Studio = { name: "", photographer: "", phone: "", lineId: "", contactOn: true };

function Mark({ id, name }: { id: MarkId; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => void drawMark(ref.current!, id, name), [id, name]);
  return <canvas ref={ref} width={160} height={160} aria-hidden="true" />;
}

/** The studio's own page: filled in once after the first sign-in, and opened again from the menu to change. */
export function SetupPage(props: { edit?: boolean; logoUrl?: string | null; onDone: (name: string, logoUrl?: string | null) => void; onBack?: () => void }) {
  const { edit } = props;
  const [f, setF] = useState<Studio>(EMPTY);
  const [ready, setReady] = useState(!edit);
  const [logo, setLogo] = useState<File | null>(null);
  const [mark, setMark] = useState<MarkId | "">("");
  const [seen, setSeen] = useState(props.logoUrl || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!edit) return;
    api("/admin/studio").then(
      (d) => {
        setF({ ...EMPTY, ...d });
        setReady(true);
      },
      (err) => setError((err as Error).message)
    );
  }, [edit]);
  useEffect(() => {
    if (!logo) return;
    const url = URL.createObjectURL(logo);
    setSeen(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) {
      setError("ใส่ชื่อ Studio ก่อน");
      name.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (edit) await api("/admin/studio", "PATCH", f);
      else {
        const tried = readTried();
        try {
          const d = await api("/setup", "POST", { ...f, studioName: f.name, ...(tried ? { ...tried, duties: ["booth"] } : { only: "studio" }) });
          if (tried?.paper && d.event) keepStyle(d.event, { ...ownStyle(d.event), paper: tried.paper });
          forgetTried();
        } catch (err) {
          // Another tab was quicker; what was typed here still counts.
          if (!(err instanceof ApiError && err.code === "SETUP_DONE")) throw err;
          await api("/admin/studio", "PATCH", f);
        }
      }
      let url = props.logoUrl;
      // Drawn now, not when it was picked: the name may have changed since.
      const file = mark ? await markFile(mark, f.name).catch(() => null) : logo;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        // The studio itself is saved by now: a bad picture must not hold the person here.
        url = await api("/admin/studio/logo", "POST", fd).then((d) => d.logoUrl, () => props.logoUrl);
      }
      props.onDone(f.name.trim(), url);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  const text = (key: "name" | "photographer" | "phone" | "lineId", max: number) => ({
    type: "text",
    value: f[key],
    maxLength: max,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setF({ ...f, [key]: e.target.value });
      if (key === "name") setError("");
    },
  });
  const shown = f.name.trim() || "ชื่อ Studio ของคุณ";
  const face = mark ? <Mark id={mark} name={f.name} /> : seen ? <img src={seen} alt="" /> : f.name.trim() ? <Letter name={f.name} /> : <span>+</span>;
  return (
    <main className="door">
      <form className="fs" noValidate onSubmit={save}>
        <div className="brand">
          <img src="/icon.svg" alt="" />
          <b>Phodee</b>
        </div>
        {edit ? (
          <div className="hi">
            <button type="button" className="back bk2" onClick={props.onBack}>← กลับโดยไม่บันทึก</button>
            <h1>ข้อมูล Studio</h1>
          </div>
        ) : (
          <div className="hi">
            <h1>
              ยินดีต้อนรับสู่ Phodee
              <br />
              <span>เพื่อนคู่ใจของคนถ่ายภาพ</span>
            </h1>
            <p className="mute">เริ่มสร้าง Studio ของคุณง่ายๆ ในหน้าเดียว แก้ทีหลังได้</p>
          </div>
        )}
        <div className="nmrow">
          <label className="lg">
            {face}
            <input
              type="file"
              accept="image/png,image/jpeg"
              aria-label="ใส่โลโก้"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (!/^image\/(png|jpeg)$/.test(file.type) || file.size > 2 * 1024 * 1024) return setError("โลโก้ใช้ไฟล์ PNG หรือ JPG ไม่เกิน 2 MB");
                setError("");
                setLogo(file);
                setMark("");
              }}
            />
          </label>
          <label className="f">
            ชื่อ Studio
            <input ref={name} {...text("name", 40)} className="nam" id="studio-name" placeholder="เช่น แสงดี สตูดิโอ" autoComplete="organization" aria-describedby="setup-error" aria-invalid={error && !f.name.trim() ? true : undefined} />
          </label>
        </div>
        <div className="mks" role="group" aria-label="โลโก้จากระบบ">
          <p className="mute sm">ยังไม่มีโลโก้ เลือกแบบนี้ไปก่อนได้</p>
          {MARKS.map(([id, n]) => (
            <button key={id} type="button" aria-label={n} title={n} aria-pressed={mark === id} onClick={() => setMark(mark === id ? "" : id)}><Mark id={id} name={f.name} /></button>
          ))}
        </div>
        <p id="setup-error" className="err" role="alert">{error}</p>
        <fieldset>
          <legend>
            ช่องทางติดต่อ <span>ไม่ใส่ก็ได้</span>
          </legend>
          <div className="two">
            <label className="f">
              LINE
              <input {...text("lineId", 40)} placeholder="@ชื่อไลน์" />
            </label>
            <label className="f">
              เบอร์โทร
              <input {...text("phone", 20)} inputMode="tel" autoComplete="tel" placeholder="08x-xxx-xxxx" />
            </label>
            <label className="f">
              ชื่อช่างภาพ
              <input {...text("photographer", 40)} placeholder="ชื่อเล่นก็ได้" />
            </label>
          </div>
        </fieldset>
        <label className="sw">
          <input type="checkbox" checked={f.contactOn} onChange={(e) => setF({ ...f, contactOn: e.target.checked })} />
          แสดงชื่อและช่องทางติดต่อให้แขกเห็น
        </label>
        <button className="go wide" disabled={busy || !ready}>{busy ? "กำลังบันทึก" : edit ? "บันทึก" : "สร้าง Studio"}</button>
      </form>
      <section className="scene" aria-label="ตัวอย่างที่แขกเห็น">
        <div className="real">
          <img src="/cards/wedding.jpg" alt="การ์ดตัวอย่าง" />
        </div>
        <div className="phone">
          <div className="scr">
            <div className="cov">
              <img src={small("backdrop_01_couple_classic")} alt="" />
              <p>
                <b>มิ้นท์ & ต้น</b>14 กุมภาพันธ์ 2027
              </p>
            </div>
            <div className="g6">
              {["backdrop_04_bridesmaids", "ceremony_02_ring_exchange", "ceremony_05_petal_aisle", "afterparty_02_friends_toast", "reception_02_cake_cutting", "backdrop_03_family_four"].map((n) => (
                <img key={n} src={small(n)} alt="" />
              ))}
            </div>
            {f.contactOn && (
              <div className="by">
                <span className="lgs">{face}</span>
                <div className={f.name.trim() ? "" : "ghost"}>
                  <b>{shown}</b>
                  {[f.photographer.trim(), f.lineId.trim() && `LINE ${f.lineId.trim()}`, f.phone.trim() && `โทร ${f.phone.trim()}`].filter(Boolean).map((x) => (
                    <p key={x}>{x}</p>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      <link rel="prefetch" href={large("reception_04_first_dance")} />
    </main>
  );
}
