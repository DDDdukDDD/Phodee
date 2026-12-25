import { useEffect, useState } from "react";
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

/** Other ways to hand over a card, for a guest whose phone cannot scan. */
export function SendRow({ sent }: { sent: Sent }) {
  const [copied, setCopied] = useState("");
  const link = linkOf(sent);
  const line = `https://line.me/R/msg/text/?${encodeURIComponent(`ภาพที่ระลึกของคุณ: ${link}?openExternalBrowser=1`)}`;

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
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [sent.image, sent.uuid]);

  const save = async () => {
    if (!file) return;
    const phone = handheld();
    if (phone && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `ภาพที่ระลึก ดูรูปเต็มได้ที่ ${link}` });
      } catch (err) {
        // Closing the share menu is a choice, not an error.
        if ((err as DOMException)?.name !== "AbortError") setNote("แชร์ไม่ได้ ลองกดค้างที่รูป แล้วเลือกแชร์");
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote(phone ? "ถ้ารูปยังไม่ลงเครื่อง กดค้างที่รูป แล้วเลือกบันทึกรูปภาพ" : "บันทึกรูปลงเครื่องแล้ว");
  };

  return (
    <>
      <div className="s-acts s-mid">
        <a className="s-pill" target="_blank" rel="noreferrer" href={line}>
          ส่งเข้า LINE
        </a>
        <button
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
        </button>
        <button type="button" className="s-pill" disabled={!file} onClick={() => void save()}>
          บันทึกรูป
        </button>
      </div>
      {note && <p role="status">{note}</p>}
    </>
  );
}

/** Turned towards the guest. It says when their phone has opened the photo, so nobody has to ask. */
export function QrScreen(props: { sent: Sent; opened: boolean; onNext: () => void }) {
  const { sent, opened } = props;
  return (
    <main className="s-qr">
      <img src={sent.image} alt="การ์ดที่สร้างแล้ว" />
      <section>
        <h1>สแกนรับรูปของคุณ</h1>
        <GuestCode sent={sent} label="QR สำหรับเปิดรูป" />
        <p className={opened ? "s-seen yes" : "s-seen"} role="status">
          {opened ? "✓ แขกเปิดรูปแล้ว" : "รอแขกสแกน"}
        </p>
        {sent.printing && <p>ส่งเข้าคิวพิมพ์แล้ว</p>}
        <button type="button" className="s-big" onClick={props.onNext}>
          แขกคนถัดไป
        </button>
        <SendRow sent={sent} />
      </section>
    </main>
  );
}
