import { eventColour, mix } from "../lib/guest";
import { guestTitle } from "../lib/unnamed";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { StudioEvent } from "./api";
import { Dialog } from "./Dialog";

/** Guests are told before they are photographed, and how to say no. */
const FACE_NOTE = ["งานนี้ค้นหารูปด้วยใบหน้าได้", "ไม่อยากให้ค้นหา เปิดอัลบั้มแล้วกดเอาหน้าคุณออกได้"];
const W = 1240;
const H = 1748;

/** One A5 sign for the whole event: guests scan it once and see every photo in the album. */
async function drawSign(event: StudioEvent, link: string): Promise<HTMLCanvasElement> {
  const title = guestTitle(event.name, event.title, "อัลบั้มรูป");
  const face = '"Anuphan", "IBM Plex Sans Thai", Tahoma, sans-serif';
  const colour = eventColour(event.themeAccent);
  const ink = mix(colour, [0, 0, 0], 0.45);
  const words = `${title}${event.dateText}สแกนเพื่อรับรูปของคุณเปิดกล้องมือถือ แล้วส่องที่ QR${FACE_NOTE.join("")}`;
  // Canvas does not trigger font loading.
  await Promise.all(
    ['400 40px "Anuphan"', '700 40px "Anuphan"'].map((f) => document.fonts?.load(f, words).catch(() => []))
  );
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  // The colour of the event around a white sheet, as on the page the QR opens.
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(44, 44, W - 88, H - 88, 56);
  else ctx.rect(44, 44, W - 88, H - 88);
  ctx.fill();

  ctx.textAlign = "center";
  const line = (text: string, y: number, size: number, weight: 400 | 700, color: string) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${face}`;
    const fit = Math.min(1, (W - 220) / Math.max(1, ctx.measureText(text).width));
    if (fit < 1) ctx.font = `${weight} ${Math.floor(size * fit)}px ${face}`;
    ctx.fillText(text, W / 2, y);
  };
  line(title, 260, 104, 700, ink);
  line(event.dateText, 345, 42, 400, "#4b5b6b");

  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, link, { width: 820, margin: 2, errorCorrectionLevel: "M", color: { dark: "#141414", light: "#ffffff" } });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, (W - 820) / 2, 440, 820, 820);

  line("สแกนเพื่อรับรูปของคุณ", 1385, 72, 700, ink);
  line("เปิดกล้องมือถือ แล้วส่องที่ QR", 1470, 42, 400, "#4b5b6b");
  if (event.faces === 1) FACE_NOTE.forEach((t, i) => line(t, 1538 + i * 48, 36, 400, "#3f4f5f"));
  line(event.studioCredit, event.faces === 1 ? 1664 : 1610, 34, 400, "#4b5b6b");
  return canvas;
}

export function EventSign({ event, onClose }: { event: StudioEvent; onClose: () => void }) {
  const link = `${window.location.origin}/album/${event.id}`;
  const [image, setImage] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let gone = false;
    drawSign(event, `${link}?openExternalBrowser=1`)
      .then((c) => !gone && setImage(c.toDataURL("image/png")))
      .catch(() => !gone && setNote("สร้างป้ายไม่สำเร็จ ลองปิดแล้วเปิดใหม่"));
    return () => {
      gone = true;
    };
  }, [event, link]);

  const print = () => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0";
    frame.srcdoc = `<style>@page{size:A5;margin:0}body{margin:0}img{display:block;width:100vw;height:100vh;object-fit:contain}</style><img src="${image}">`;
    frame.onload = () => {
      frame.contentWindow!.onafterprint = () => frame.remove();
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
    };
    document.body.append(frame);
  };

  return (
    <Dialog title="QR เดียวทั้งงาน" onClose={onClose}>
      <div className="sign">
        {image ? <img src={image} alt={`ป้าย QR อัลบั้มของ ${event.name}`} /> : <span />}
        <div className="stack">
          <p>
            {event.shareAll || event.duties?.some((d) => d !== "booth")
              ? "ตั้งป้ายนี้ไว้ที่โต๊ะ แขกสแกนครั้งเดียว เห็นทุกรูปที่ถ่าย รูปใหม่ขึ้นในอัลบั้มเองในไม่กี่วินาที"
              : "ตอนนี้แขกที่สแกนจะเห็นเฉพาะรูปที่กดสร้าง QR แล้ว อยากให้เห็นทุกรูปที่ถ่าย ให้เจ้าของแก้งานนี้ แล้วเลือก “ทุกรูปที่ถ่าย”"}
          </p>
          <a className="go" href={image || undefined} aria-disabled={!image} download={`QR-${event.name.replace(/[\\/:*?"<>|]/g, "-")}.png`}>
            บันทึกป้ายเป็นรูป
          </a>
          <div className="links">
            <button className="txt" disabled={!image} onClick={print}>
              พิมพ์ป้าย
            </button>
            <button
              className="txt"
              onClick={() =>
                navigator.clipboard.writeText(link).then(
                  () => setNote("คัดลอกแล้ว"),
                  () => setNote(link)
                )
              }
            >
              คัดลอกลิงก์
            </button>
            <a className="txt" target="_blank" rel="noreferrer" href={link}>
              เปิดอัลบั้ม
            </a>
          </div>
          <p className="small mute" role="status">
            {note || "พิมพ์ขนาด A5 หรือเปิดรูปป้ายค้างไว้บน iPad ก็ได้"}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
