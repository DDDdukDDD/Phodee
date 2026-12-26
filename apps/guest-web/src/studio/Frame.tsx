import { useState } from "react";
import type { Role } from "./api";
import { Icon } from "./Icon";
import { Item, Menu } from "./Menu";
import { ThemePicker } from "./ThemePicker";

export type Tab = "home" | "work" | "sent" | "setup" | "guide" | "plans" | "admin" | "settings";

const MAIN = [
  ["home", "calendar", "งาน"],
  ["work", "card", "ทำการ์ด"],
  ["sent", "image", "การ์ดของฉัน"],
] as const;

/** The three screens of a working day. Drawn across the top, and again at the bottom of a phone. */
export function MainMenu(props: { place: "top" | "bottom"; current: Tab; sentAlert?: string; onGo: (t: Tab) => void }) {
  return (
    <nav className={`s-nav ${props.place}`} aria-label="เมนูหลัก">
      {MAIN.map(([id, icon, label]) => (
        <button key={id} type="button" aria-current={props.current === id ? "page" : undefined} onClick={() => props.onGo(id)}>
          <Icon name={icon} />
          <span>{label}</span>
          {id === "sent" && props.sentAlert && <em>{props.sentAlert}</em>}
        </button>
      ))}
    </nav>
  );
}

const savedName = (key: string) => {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

/** Everything that is not needed while guests are waiting. */
function Account(props: { role: Role; studioName: string; asks: number; admin: boolean; alert?: string; onGo: (t: Tab) => void; onSignOut: () => void }) {
  const owner = props.role === "owner";
  // Helpers share one PIN, so the name is only what this device calls the person using it.
  const key = `189_name_${owner ? "เจ้าของ" : "ผู้ช่วย"}`;
  const [name, setName] = useState(() => savedName(key));
  const shown = name.trim() || (owner ? props.studioName : "ผู้ช่วย") || "Phodee";
  const waiting = props.asks + (props.alert ? 1 : 0);
  return (
    <Menu
      label={`บัญชี ${shown}${props.asks ? ` มีคำขอรอ ${props.asks}` : ""}`}
      className="s-me"
      face={
        <>
          {[...shown].find((c) => /[\p{L}\p{N}]/u.test(c))?.toUpperCase() || "P"}
          {waiting > 0 && <em aria-hidden="true">{props.asks || "!"}</em>}
        </>
      }
    >
      <p className="s-who">
        <b>{shown}</b>
        <span className="mute">{owner ? "เจ้าของ" : props.studioName ? `ผู้ช่วยของ ${props.studioName}` : "ผู้ช่วย"}</span>
      </p>
      {props.admin && (
        <Item onClick={() => props.onGo("admin")}>
          ผู้ดูแล Phodee {props.asks > 0 && <em>{props.asks}</em>}
        </Item>
      )}
      {owner && <Item onClick={() => props.onGo("settings")}>ชื่อและทีมงาน {props.alert && <em>{props.alert}</em>}</Item>}
      {owner && <Item onClick={() => props.onGo("plans")}>แพ็กเกจและการจ่ายเงิน</Item>}
      <Item onClick={() => window.open("/manual", "_blank", "noopener")}>คู่มือ</Item>
      {/* In a new tab, so the camera and the card being made stay as they are. */}
      <Item onClick={() => window.open("/", "_blank", "noopener")}>ดูหน้าเว็บ Phodee</Item>
      <details>
        <summary>หน้าจอของเครื่องนี้</summary>
        <ThemePicker />
        <label className="field">
          ชื่อที่แสดงบนเครื่องนี้
          <input
            id="my-name"
            maxLength={30}
            autoComplete="off"
            placeholder={owner ? props.studioName || "ชื่อของคุณ" : "ผู้ช่วย"}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              try {
                localStorage.setItem(key, e.target.value.trim());
              } catch {}
            }}
          />
        </label>
      </details>
      <Item onClick={props.onSignOut}>ออกจากระบบ</Item>
    </Menu>
  );
}

export function Header(props: {
  current: Tab;
  sentAlert?: string;
  /** What is left of a trial event, for the owner. */
  trial?: string;
  account: Omit<Parameters<typeof Account>[0], "onGo">;
  onGo: (t: Tab) => void;
}) {
  return (
    <header className="s-top">
      {/* Stays inside: leaving the page would let go of a connected camera. */}
      <div className="s-brand">
        <button type="button" aria-label="Phodee กลับไปหน้างาน" onClick={() => props.onGo("home")}>
          Phodee<i>.</i>
        </button>
      </div>
      <MainMenu place="top" current={props.current} sentAlert={props.sentAlert} onGo={props.onGo} />
      <div className="s-mine">
        {props.trial && (
          <button type="button" className="txt" onClick={() => props.onGo("plans")}>
            {props.trial}
          </button>
        )}
        <Account {...props.account} onGo={props.onGo} />
      </div>
    </header>
  );
}
