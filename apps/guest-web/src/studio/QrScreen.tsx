import { useEffect, useState } from "react";
import { savePicture, sendPicture } from "../lib/picture";
import { handheld } from "./AddPhotos";
import { QrCode } from "./Invite";

export interface Sent {
  uuid: string;
  guestUrl: string;
  image: string;
  printing?: boolean;
}

const linkOf = (s: Pick<Sent, "guestUrl">) => s.guestUrl.split("?")[0];

/** The code guests scan. It opens in the phone's own browser, where photos can be saved. */
export const GuestCode = ({ sent, label }: { sent: Pick<Sent, "guestUrl">; label: string }) => (
  <div className="s-code">
    <QrCode text={`${linkOf(sent)}?openExternalBrowser=1`} label={label} />
  </div>
);

/** Keeping the card, or sending the picture itself to LINE and other apps. */
export function SendRow({ sent, main }: { sent: Sent; main?: boolean }) {
  const [copied, setCopied] = useState("");
  const link = linkOf(sent);

  // Made ready ahead, because phones open the share menu only straight after a tap.
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    let gone = false;
    setFile(null);
    setNote("");
    setCopied("");
    fetch(sent.image)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("gone"))))
      .then((b) => !gone && setFile(new File([b], `photo-${sent.uuid.slice(0, 8)}.jpg`, { type: b.type || "image/jpeg" })))
      .catch(() => !gone && setNote("เตรียมรูปไม่ได้ ใช้ลิงก์แทนได้"));
    return () => {
      gone = true;
    };
  }, [sent.image, sent.uuid]);

  return (
    <>
      {main && (
        <button type="button" className="s-big" disabled={!file} onClick={() => file && void savePicture(file).then(setNote)}>
          บันทึกรูป
        </button>
      )}
      <div className="s-acts s-mid">
        <button type="button" className="s-pill" disabled={!file} onClick={() => file && void sendPicture(file).then(setNote)}>
          {handheld() ? "ส่งรูปเข้า LINE / แอปอื่น" : "คัดลอกรูปไปวางใน LINE"}
        </button>
        {!main && (
          <button type="button" className="s-pill" disabled={!file} onClick={() => file && void savePicture(file).then(setNote)}>
            บันทึกรูป
          </button>
        )}
        {link && <button
          type="button"
          className="s-pill"
          onClick={() =>
            navigator.clipboard.writeText(link).then(
              () => setCopied("คัดลอกแล้ว"),
              () => setCopied(link)
            )
          }
        >
          {copied || "คัดลอกลิงก์"}
        </button>}
      </div>
      {note && <p role="status">{note}</p>}
    </>
  );
}

/** A phone cannot scan its own screen, so there the card is kept or sent first. The last way used is remembered. */
const WAY = "189_card_end";
export const phone = () => handheld() && window.matchMedia("(max-width: 699px), (max-height: 499px)").matches;
const readWay = () => {
  try {
    return localStorage.getItem(WAY) === "qr" ? "qr" : "keep";
  } catch {
    return "keep";
  }
};

/** The finished card. The QR says when a phone has opened the photo, so nobody has to ask. */
export function QrScreen(props: {
  sent: Sent;
  opened: boolean;
  /** Cards are making themselves: whether the next one is ready to take this one's place. */
  auto: "off" | "waiting" | "ready";
  onNext: () => void;
  /** The card is of example photos: leads on to the person's own. */
  onOwn?: () => void;
}) {
  const { sent, opened, auto, onOwn } = props;
  const [small] = useState(phone);
  const [way, setWay] = useState(readWay);
  const keep = !sent.guestUrl || (small && auto === "off" && way === "keep");
  const choose = (to: "qr" | "keep") => {
    setWay(to);
    try {
      localStorage.setItem(WAY, to);
    } catch {}
  };
  // The next QR waits until this one was opened, or has had a fair time on screen.
  const [shown] = useState(() => Date.now());
  useEffect(() => {
    if (auto !== "ready") return;
    const t = window.setTimeout(props.onNext, opened ? 4000 : Math.max(4000, 45_000 - (Date.now() - shown)));
    return () => window.clearTimeout(t);
  }, [auto, opened, sent.uuid]);

  if (keep) {
    return (
      <main className="s-qr s-keep">
        <img src={sent.image} alt="การ์ดที่สร้างแล้ว" />
        <section>
          <h1>การ์ดเสร็จแล้ว</h1>
          {sent.printing && <p>ส่งเข้าคิวพิมพ์แล้ว</p>}
          <SendRow sent={sent} main />
          {sent.guestUrl && (
            <button type="button" className="s-pill" onClick={() => choose("qr")}>
              ให้คนอื่นสแกน QR
            </button>
          )}
          {onOwn && (
            <button type="button" className="s-pill" onClick={onOwn}>
              ใช้กับรูปของฉัน
            </button>
          )}
          <button type="button" className="s-plain" onClick={props.onNext}>
            {onOwn ? "กลับไปแต่งต่อ" : "ทำใบต่อไป"}
          </button>
        </section>
      </main>
    );
  }
  return (
    <main className="s-qr">
      <img src={sent.image} alt="การ์ดที่สร้างแล้ว" />
      <section>
        <h1>{onOwn ? "ลองสแกนด้วยมือถือ" : "สแกนรับรูปของคุณ"}</h1>
        <GuestCode sent={sent} label="QR สำหรับเปิดรูป" />
        {onOwn ? (
          <p>จะเปิดหน้าเดียวกับที่คนรับรูปเห็น</p>
        ) : (
          <p className={opened ? "s-seen yes" : "s-seen"} role="status">
            {opened ? "✓ เปิดรูปแล้ว" : "รอสแกน"}
          </p>
        )}
        {auto !== "off" && <p>{auto === "ready" ? "ชุดถัดไปพร้อมแล้ว จะขึ้นเองหลังสแกน" : "ถ่ายชุดต่อไปได้เลย"}</p>}
        {sent.printing && <p>ส่งเข้าคิวพิมพ์แล้ว</p>}
        <button type="button" className="s-big" onClick={onOwn ?? props.onNext}>
          {onOwn ? "ใช้กับรูปของฉัน" : "ทำใบต่อไป"}
        </button>
        {onOwn && (
          <button type="button" className="s-plain" onClick={props.onNext}>
            กลับไปแต่งต่อ
          </button>
        )}
        {small && auto === "off" ? (
          <button type="button" className="s-pill" onClick={() => choose("keep")}>
            บันทึกหรือส่งรูปแทน
          </button>
        ) : (
          <SendRow sent={sent} />
        )}
      </section>
    </main>
  );
}
