import { useState } from "react";
import { tryLook, type Ground } from "./studio/flow/look";

const NAMES: [Ground, string][] = [
  ["light", "ขาว"],
  ["dark", "เข้ม"],
];

/** The Studio as it really looks, in either of its two grounds. A first-time visitor meets the chosen one inside. */
export function StudioLook({ marks }: { marks: number }) {
  const [bg, setBg] = useState<Ground>("light");
  const [both, setBoth] = useState(false);
  return (
    <>
      <div className="lp-look" role="group" aria-label="สีพื้นหลัง Studio" onPointerEnter={() => setBoth(true)} onFocus={() => setBoth(true)}>
        <span>สีพื้นหลัง</span>
        {NAMES.map(([k, n]) => (
          <button key={k} type="button" aria-pressed={bg === k} onClick={() => (setBoth(true), setBg(k), tryLook(k))}>
            <i className={k} aria-hidden="true" />
            {n}
          </button>
        ))}
      </div>
      <div className="lp-studio">
        {NAMES.filter(([k]) => k === "light" || both).map(([k, n]) => (
          <picture key={k} className={k === bg ? "" : "off"}>
            <source media="(max-width: 699px)" srcSet={`/landing/studio-phone${k === "light" ? "-light" : ""}.webp`} width={720} height={1440} />
            <img src={`/landing/studio${k === "light" ? "-light" : ""}.webp`} width={1600} height={925} alt={k === bg ? `หน้าจอ Phodee Studio พื้น${n} มีแท็บ Backdrop บรรยากาศ และ Photobooth รูปจากงานให้เลือก และการ์ดที่กำลังแต่ง` : ""} loading={k === "light" ? "lazy" : "eager"} />
          </picture>
        ))}
        {Array.from({ length: marks }, (_, i) => (
          <b key={i} aria-hidden="true">{i + 1}</b>
        ))}
      </div>
    </>
  );
}
