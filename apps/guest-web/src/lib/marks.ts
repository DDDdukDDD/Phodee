/** The letter a name is known by: a Thai vowel written in front is not it. */
export const firstLetter = (name: string) => [...name.trim()].find((c) => !/[เแโใไ]/.test(c)) || "";

/** Logos for a studio that has none of its own yet: four carry its letter, four a sign of the work. */
export const MARKS = [
  ["navy", "ตัวอักษร พื้นกรมท่า"],
  ["ring", "ตัวอักษรในวงทอง"],
  ["blush", "ตัวอักษรน่ารัก พื้นชมพู"],
  ["sun", "ตัวอักษร พื้นเหลือง"],
  ["lens", "รูรับแสง"],
  ["camera", "กล้อง"],
  ["heart", "หัวใจในกรอบรูป"],
  ["leaf", "ช่อใบไม้"],
] as const;
export type MarkId = (typeof MARKS)[number][0];

const LETTER: Partial<Record<MarkId, [ground: string, ink: string, font: string]>> = {
  navy: ["#0C2B45", "#FFFFFF", '600 250px "Noto Serif Thai", Anuphan, serif'],
  ring: ["#FBF6EC", "#8A6420", '600 210px "Noto Serif Thai", Anuphan, serif'],
  blush: ["#F6D5D3", "#7C2F43", "600 260px Mali, Anuphan, sans-serif"],
  sun: ["#FFD54A", "#0B1B2B", "700 270px Anuphan, sans-serif"],
};
const GROUND: Partial<Record<MarkId, string>> = { lens: "#14202C", camera: "#DCE9F4", heart: "#FFF1EE", leaf: "#22473A" };

/** Draws one logo, filling a square canvas of any size. */
export async function drawMark(canvas: HTMLCanvasElement, id: MarkId, name: string) {
  const say = firstLetter(name) || "ก";
  const own = LETTER[id];
  if (own) await document.fonts?.load(own[2], say).catch(() => {});
  const c = canvas.getContext("2d")!;
  c.setTransform(canvas.width / 512, 0, 0, canvas.height / 512, 0, 0);
  c.fillStyle = own?.[0] || GROUND[id]!;
  c.fillRect(0, 0, 512, 512);
  c.lineCap = c.lineJoin = "round";
  if (own) {
    if (id === "ring") {
      c.strokeStyle = "#C79A3E";
      c.lineWidth = 7;
      c.beginPath();
      c.arc(256, 256, 196, 0, 7);
      c.stroke();
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(256, 256, 178, 0, 7);
      c.stroke();
    }
    c.fillStyle = own[1];
    c.font = own[2];
    c.textAlign = "left";
    const m = c.measureText(say);
    // By its real outline: Thai letters sit high in their line.
    c.fillText(say, 256 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, 256 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return;
  }
  if (id === "lens") {
    c.strokeStyle = "#FFD54A";
    c.lineWidth = 15;
    c.beginPath();
    c.arc(256, 256, 158, 0, 7);
    c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const b = a + 2.05;
      c.beginPath();
      c.moveTo(256 + 158 * Math.cos(a), 256 + 158 * Math.sin(a));
      c.lineTo(256 + 158 * Math.cos(b), 256 + 158 * Math.sin(b));
      c.stroke();
    }
  } else if (id === "camera") {
    c.fillStyle = "#0C4369";
    c.beginPath();
    c.roundRect(104, 176, 304, 206, 34);
    c.roundRect(196, 134, 120, 70, 22);
    c.fill();
    c.fillStyle = "#DCE9F4";
    c.beginPath();
    c.arc(256, 280, 70, 0, 7);
    c.fill();
    c.fillStyle = "#0C4369";
    c.beginPath();
    c.arc(256, 280, 43, 0, 7);
    c.fill();
    c.fillStyle = "#FFD54A";
    c.beginPath();
    c.arc(364, 220, 14, 0, 7);
    c.fill();
  } else if (id === "heart") {
    c.strokeStyle = "#C2455E";
    c.lineWidth = 15;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      c.beginPath();
      c.moveTo(256 + x * 150, 256 + y * 84);
      c.lineTo(256 + x * 150, 256 + y * 150);
      c.lineTo(256 + x * 84, 256 + y * 150);
      c.stroke();
    }
    c.fillStyle = "#C2455E";
    c.beginPath();
    c.moveTo(256, 346);
    c.bezierCurveTo(112, 256, 166, 158, 256, 218);
    c.bezierCurveTo(346, 158, 400, 256, 256, 346);
    c.fill();
  } else {
    c.strokeStyle = c.fillStyle = "#E9D9A8";
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(256, 412);
    c.lineTo(256, 130);
    c.stroke();
    const leaf = (x: number, y: number, turn: number, long: number) => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(long * 0.5, -long * 0.36, long, 0);
      c.quadraticCurveTo(long * 0.5, long * 0.36, 0, 0);
      c.fill();
      c.restore();
    };
    for (let i = 0; i < 4; i++) {
      leaf(256, 366 - i * 62, -0.62, 124 - i * 16);
      leaf(256, 366 - i * 62, Math.PI + 0.62, 124 - i * 16);
    }
    leaf(256, 148, -Math.PI / 2, 78);
  }
}

export async function markFile(id: MarkId, name: string): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  await drawMark(canvas, id, name);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("ทำโลโก้ไม่ได้ ลองเลือกอีกครั้ง");
  return new File([blob], "logo.png", { type: "image/png" });
}
