import { useEffect, useState } from "react";
import { CardCanvas } from "../CardCanvas";
import { CLOUD_TEMPLATES, getCloudTemplate } from "../lib/templates";
import { Icon } from "./Icon";

/** The same examples as the home page, drawn by the code that makes the real cards. `tall` is a share of the strips' height. */
const CARDS = [
  { design: "garden-strip", photos: ["wedding-1", "wedding-2", "wedding-3"], title: "มิ้นท์ & ต้น", date: "14 ก.พ. 2027", tall: 1 },
  { design: "film-strip", photos: ["corp-1", "corp-2", "corp-3", "corp-4"], title: "ปีใหม่ 2027", date: "8 ม.ค. 2027", tall: 1 },
  { design: "polaroid-card", photos: ["grad-1"], title: "บัณฑิต 2027", date: "12 มี.ค. 2027", tall: 0.64 },
  { design: "ticket-wide", photos: ["event-3"], title: "เปิดร้าน", date: "1 พ.ค. 2027", tall: 0.285 },
  { design: "pop-strip", photos: ["party-1", "party-2", "party-3"], title: "HBD ข้าวหอม", date: "5 มิ.ย. 2027", tall: 1 },
] as const;
const STEPS = [
  ["camera", "ถ่ายรูป", "ใช้มือถือหรือกล้องที่มีอยู่"],
  ["brush", "เลือกแบบการ์ด", `${CLOUD_TEMPLATES.filter((t) => !t.plain).length} แบบ เปลี่ยนสีและข้อความได้`],
  ["sent", "เก็บหรือส่งต่อ", "บันทึก ส่งเข้า LINE หรือให้สแกน QR"],
] as const;

const Example = ({ card }: { card: (typeof CARDS)[number] }) => (
  <div style={{ "--tall": `calc(var(--h) * ${card.tall})` } as React.CSSProperties}>
    <CardCanvas
      template={getCloudTemplate(card.design)}
      photoUrls={card.photos.map((p) => `/landing/${p}.jpg`)}
      branding={{ title: card.title, subtitle: card.date, footerText: "", watermarkText: "", accent: "#0C4369" }}
      height={440 * card.tall}
    />
  </div>
);

/** Beside the sign-in form: what Phodee makes, and how. Not drawn at all where there is no room for it. */
export function DoorScene() {
  const [room] = useState(() => window.matchMedia("(min-width: 861px) and (orientation: landscape)"));
  const [on, setOn] = useState(room.matches);
  useEffect(() => {
    const look = () => setOn(room.matches);
    room.addEventListener("change", look);
    return () => room.removeEventListener("change", look);
  }, [room]);
  if (!on) return null;
  return (
    <aside className="door-scene">
      <p className="door-say">
        <span>ถ่ายรูป แล้วทำเป็น</span> <span>การ์ดสวยๆ ได้ทุกงาน</span>
      </p>
      <div className="door-cards" aria-hidden="true">
        <Example card={CARDS[0]} />
        <Example card={CARDS[1]} />
        <div className="door-pair">
          <Example card={CARDS[2]} />
          <Example card={CARDS[3]} />
        </div>
        <Example card={CARDS[4]} />
      </div>
      <ol>
        {STEPS.map(([icon, what, how]) => (
          <li key={what}>
            <i>
              <Icon name={icon} />
            </i>
            <b>{what}</b>
            <span>{how}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
