/** Handing the picture itself to another app, or keeping it on this device. Both answer with a line to show, or "". */
const touch = () => window.matchMedia("(pointer: coarse)").matches;
// An iPad calls itself a Mac, but only the iPad has a touch screen.
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const canShare = (file: File) => Boolean(navigator.canShare?.({ files: [file] }));
const HOLD = "แตะค้างที่รูป แล้วเลือกแชร์หรือบันทึกรูปภาพ";

/** Only the file goes along: with words or a link beside it, some apps post those and drop the picture. */
async function share(file: File): Promise<string> {
  try {
    await navigator.share({ files: [file] });
    return "";
  } catch (err) {
    // Closing the share menu is a choice, not an error.
    return (err as DOMException)?.name === "AbortError" ? "" : HOLD;
  }
}

/** Copying is the one way every chat on a computer takes a picture; browsers copy pictures as PNG only. */
async function asPng(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  img.close();
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("png"))), "image/png"));
}

export async function sendPicture(file: File): Promise<string> {
  if (touch()) return canShare(file) ? share(file) : HOLD;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": asPng(file) })]);
    return "คัดลอกรูปแล้ว เปิดแชต LINE หรือแอปอื่น แล้วกดวาง (Ctrl+V)";
  } catch {
    return "คัดลอกรูปไม่ได้ กด “บันทึกรูป” แล้วแนบไฟล์แทน";
  }
}

export async function savePicture(file: File): Promise<string> {
  // iPhones put a picture in Photos only through the share menu. Android's menu has no such choice, so it downloads.
  if (apple() && canShare(file)) return share(file);
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return touch() ? "บันทึกแล้ว ถ้าไม่เห็นในเครื่อง แตะค้างที่รูป แล้วเลือกบันทึกรูปภาพ" : "บันทึกรูปลงเครื่องแล้ว";
}
