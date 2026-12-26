import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Dialog } from "./Dialog";

export function QrCode({ text, label }: { text: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) void QRCode.toCanvas(canvas.current, text, { width: 360, margin: 2, color: { dark: "#0B1B2B", light: "#FFFFFF" } });
  }, [text]);
  return <canvas ref={canvas} className="qr-code" role="img" aria-label={label} />;
}

/** The link says which studio; the PIN is told separately, so a forwarded link alone opens nothing. */
export function Invite({ onClose }: { onClose: () => void }) {
  const [team, setTeam] = useState<{ studio: string; invite: string; pin: string } | null>(null);
  const [said, setSaid] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("/team")
      .then(setTeam)
      .catch((err) => setSaid((err as Error).message));
  }, []);

  const link = team ? `${window.location.origin}/join/${team.invite}` : "";
  const newPin = async () => {
    setBusy(true);
    try {
      setTeam(await api("/team/pin", "POST"));
      setSaid("เปลี่ยน PIN แล้ว ผู้ช่วยทุกคนต้องใส่เลขใหม่");
    } catch (err) {
      setSaid((err as Error).message);
    } finally {
      setSure(false);
      setBusy(false);
    }
  };

  return (
    <Dialog title="เชิญผู้ช่วยหน้างาน" onClose={onClose}>
      <div className="invite">
        <p className="mute">ให้ผู้ช่วยสแกน QR หรือเปิดลิงก์ แล้วใส่ PIN ไม่ต้องสมัครบัญชี</p>
        {team && (
          <>
            <QrCode text={link} label={`QR เชิญผู้ช่วย ${team.studio}`} />
            <div className="invite-pin">
              <p>
                <span className="small mute">PIN ผู้ช่วย</span>
                <b>
                  {team.pin.slice(0, 3)} {team.pin.slice(3)}
                </b>
              </p>
              {!sure && (
                <button className="txt" onClick={() => setSure(true)}>
                  เปลี่ยน PIN
                </button>
              )}
            </div>
            {sure && (
              <div className="tip">
                ผู้ช่วยที่เข้าอยู่จะออกจากระบบทันที และต้องใส่ PIN ใหม่
                <div className="links">
                  <button className="txt" disabled={busy} onClick={() => void newPin()}>
                    เปลี่ยนเลย
                  </button>
                  <button className="txt" onClick={() => setSure(false)}>
                    ไม่เปลี่ยน
                  </button>
                </div>
              </div>
            )}
            <a
              className="go"
              target="_blank"
              rel="noreferrer"
              href={`https://line.me/R/msg/text/?${encodeURIComponent(`${team.studio || "เรา"} ชวนคุณเป็นผู้ช่วยหน้างาน เปิดลิงก์นี้แล้วใส่ PIN: ${link}`)}`}
            >
              ส่งลิงก์ทาง LINE
            </a>
            <button
              className="go quiet"
              onClick={() =>
                navigator.clipboard.writeText(link).then(
                  () => setSaid("คัดลอกลิงก์แล้ว"),
                  () => setSaid(link)
                )
              }
            >
              คัดลอกลิงก์
            </button>
            <p className="small mute">บอก PIN แยกจากลิงก์ คนที่ได้แค่ลิงก์จะเข้าไม่ได้</p>
            <p className="small mute">
              <b>ผู้ช่วยทำได้</b> เพิ่มรูป ทำการ์ด สร้าง QR
              <br />
              <b>ทำไม่ได้</b> สร้าง แก้ไข หรือลบงาน และดูแพ็กเกจ
            </p>
          </>
        )}
        {said && <p role="status">{said}</p>}
      </div>
    </Dialog>
  );
}
