import { useEffect, useState } from "react";
import { Back } from "./Back";
import { Split } from "./Split";

export function Home({ fromAlbum = false, title, note }: { fromAlbum?: boolean; title?: string; note?: string }) {
  const [code, setCode] = useState("");
  // Also shown in place of a card or album that is gone, which has no colour of its own.
  useEffect(() => {
    document.documentElement.dataset.color = "phodee";
  }, []);
  const clean = code.trim().replace(/^#/, "").replace(/[^a-zA-Z0-9-]/g, "");
  return (
    <Split>
      <Back logo />
      <h1>{title || (fromAlbum ? "เปิดอัลบั้มจากการ์ดของคุณ" : "รับรูปของคุณ")}</h1>
      <p className="mute">
        {note ||
          (fromAlbum
            ? "สแกน QR ที่หน้างาน แล้วแตะ “ทั้งอัลบั้ม” หรือกรอกรหัสใต้รูป"
            : "สแกน QR ที่หน้างาน หรือกรอกรหัสใต้รูป")}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (clean) window.location.href = `/p/${clean}`;
        }}
      >
        <label className="field">
          รหัสรูป
          <input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="7f3e925e-62c1" autoCapitalize="none" autoComplete="off" spellCheck={false} />
        </label>
        <button className="go" disabled={!clean}>เปิดรูป</button>
      </form>
      <p className="small mute"><a href="/studio">เข้าระบบทีมงาน</a></p>
    </Split>
  );
}
