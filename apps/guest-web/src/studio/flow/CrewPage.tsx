import { useEffect, useState } from "react";
import { api, ApiError, type Duty } from "../api";
import { Letter } from "./parts";
import { DUTY } from "./words";
import { useStudioLook } from "./look";
import "./flow.css";
import "./extra.css";

/** Where the team's QR lands: a name, and straight to that duty of that event. */
export function CrewPage({ code }: { code: string }) {
  const [look] = useStudioLook();
  const [it, setIt] = useState<{ event: string; dateText: string; studio: string; duty: Duty } | null>(null);
  const [gone, setGone] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [inside, setInside] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = () => {
    setGone("");
    api(`/public/crew/${code}`).then(setIt, (err) => setGone((err as Error).message));
  };
  useEffect(() => {
    document.title = "เข้าทีมงาน | Phodee";
    load();
  }, []);
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("ใส่ชื่อของคุณก่อน");
    setBusy(true);
    setError("");
    try {
      const d = await api(`/public/crew/${code}`, "POST", { name });
      window.location.replace(`/studio#e/${d.eventId}/${d.duty}`);
    } catch (err) {
      setInside(err instanceof ApiError && err.code === "SIGNED_IN");
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="flv" data-bg={look.bg} data-btn={look.btn}>
      <div className="fl">
        <main className="jn">
          {gone ? (
            <div className="box stack">
              <h1>เข้างานไม่ได้</h1>
              <p role="alert">{gone}</p>
              <button type="button" className="go wide" onClick={load}>ลองอีกครั้ง</button>
            </div>
          ) : (
            it && (
              <form className="box stack" noValidate onSubmit={join}>
                <div className="jl">
                  <span className="ava"><Letter name={it.studio || "P"} /></span>
                  <span className="mute">{it.studio || "ช่างหลัก"} ชวนคุณเข้าทีม</span>
                </div>
                <div>
                  <h1>{it.duty === "roam" ? "ถ่ายและคัดรูปบรรยากาศ" : `ถ่าย ${DUTY[it.duty].name}`}</h1>
                  <p>{[it.event, it.dateText].filter(Boolean).join(" · ")}</p>
                </div>
                <label className="f">
                  ชื่อของคุณ
                  <input id="crew-name" type="text" maxLength={30} autoComplete="nickname" placeholder="เช่น ช่างต้น" aria-describedby="crew-error" value={name} onChange={(e) => (setName(e.target.value), setError(""))} />
                </label>
                <p id="crew-error" className="err" role="alert">{error}</p>
                {inside ? <a className="go wide" href="/studio">เปิด Studio ที่เข้าอยู่</a> : <button className="go wide" disabled={busy}>{busy ? "กำลังเข้างาน" : "เข้างาน"}</button>}
                <p className="mute sm">ไม่ต้องสมัคร เห็นเฉพาะหน้าที่นี้ของงานนี้ และหมดสิทธิ์เองใน 3 วัน</p>
              </form>
            )
          )}
        </main>
      </div>
    </div>
  );
}
