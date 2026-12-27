import { useEffect, useState } from "react";
import { CLOUD_TEMPLATES } from "../lib/templates";
import { Icon } from "./Icon";

/** Real cards, kept as pictures so they are there at once. `tall` is a share of the strips' height, `shape` the width over the height. */
const CARDS = [
  { id: "wedding", tall: 1, shape: 1 / 3 },
  { id: "corp", tall: 1, shape: 1 / 3 },
  { id: "grad-photo", tall: 0.64, shape: 2 / 3 },
  { id: "shop", tall: 0.285, shape: 3 / 2 },
  { id: "party", tall: 1, shape: 1 / 3 },
] as const;
const STEPS = [
  ["camera", "ถ่ายรูป", "ใช้มือถือหรือกล้องที่มีอยู่"],
  ["brush", "เลือกแบบการ์ด", `${CLOUD_TEMPLATES.filter((t) => !t.plain).length} แบบ เปลี่ยนสีและข้อความได้`],
  ["sent", "เก็บหรือส่งต่อ", "บันทึก ส่งเข้า LINE หรือให้สแกน QR"],
] as const;

const Example = ({ card }: { card: (typeof CARDS)[number] }) => (
  <div style={{ "--tall": `calc(var(--h) * ${card.tall})`, "--ratio": card.shape } as React.CSSProperties}>
    <img className="card-canvas" src={`/cards/${card.id}.jpg`} alt="" />
  </div>
);

/** Beside the sign-in form, or above it on an upright tablet: what Phodee makes, and how. Not drawn at all where there is no room for it. */
export function DoorScene() {
  const [room] = useState(() => window.matchMedia("(min-width: 861px) and (orientation: landscape), (min-width: 700px) and (min-height: 900px) and (orientation: portrait)"));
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
