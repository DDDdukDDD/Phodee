import { canvasToJpegBlob } from "./canvasComposer";
import { bake, type Edit, frame, openTable, paint, plainColour, sharpen, type Table } from "./develop";

const tables = new Map<string, Promise<Table>>();
/** A studio's look file, fetched once. */
export function loadLut(id: string): Promise<Table | null> {
  if (!id) return Promise.resolve(null);
  let t = tables.get(id);
  if (!t) {
    t = fetch(`/api/luts/${id}`).then(async (r) => {
      if (!r.ok) throw new Error("เปิด LUT ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
      return openTable(await r.arrayBuffer());
    });
    t.catch(() => tables.delete(id));
    tables.set(id, t);
  }
  return t;
}
export const keepLut = (id: string, t: Table) => void tables.set(id, Promise.resolve(t));

// Every photo of an event usually has the same look: its table is worked out once.
let last: { key: string; table: Table } | null = null;
export function tableOf(e: Edit, lut: Table | null): Table {
  const key = JSON.stringify([e.tone, lut ? e.lut : "", e.strength, e.exposure, e.contrast, e.highlights, e.shadows, e.temp, e.tint, e.saturation]);
  if (last?.key !== key) last = { key, table: bake(e, lut) };
  return last.table;
}

export type Picture = { source: CanvasImageSource; width: number; height: number };

/** The kept part of the photo, turned and straightened, with its colours untouched. */
export function cut(p: Picture, e: Edit, most: number): HTMLCanvasElement {
  const f = frame(p.width, p.height, e);
  const k = Math.min(1, most / Math.max(f.fw, f.fh));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(f.fw * k));
  c.height = Math.max(1, Math.round(f.fh * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(k, k);
  ctx.rotate(f.rad);
  ctx.translate(-f.cx, -f.cy);
  ctx.rotate((e.turn * Math.PI) / 2);
  ctx.drawImage(p.source, -p.width / 2, -p.height / 2, p.width, p.height);
  return c;
}

/** Colours and sharpness, in place. `size` is how large the finished photo will be, so a small preview looks the same. */
export function colour(c: HTMLCanvasElement, e: Edit, lut: Table | null, size = Math.max(c.width, c.height)): void {
  if (plainColour(e) && !e.sharpen) return;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  if (!plainColour(e)) paint(img.data, tableOf(e, lut));
  sharpen(img.data, c.width, c.height, e.sharpen * Math.min(1, Math.max(c.width, c.height) / size));
  ctx.putImageData(img, 0, 0);
}

export interface Developed {
  file: Blob;
  thumb: Blob;
  width: number;
  height: number;
}
export async function develop(p: Picture, e: Edit): Promise<Developed> {
  const lut = await loadLut(e.lut);
  const c = cut(p, e, 2400);
  colour(c, e, lut);
  const k = Math.min(1, 480 / Math.max(c.width, c.height));
  const t = document.createElement("canvas");
  t.width = Math.max(1, Math.round(c.width * k));
  t.height = Math.max(1, Math.round(c.height * k));
  t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
  const [file, thumb] = await Promise.all([canvasToJpegBlob(c, 0.88), canvasToJpegBlob(t, 0.8)]);
  return { file, thumb, width: c.width, height: c.height };
}

export async function openPicture(url: string): Promise<Picture & { bytes: number }> {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw new Error("เปิดรูปนี้ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
  const blob = await r.blob();
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  try {
    await img.decode();
  } finally {
    // Once decoded, the picture no longer needs its address.
    window.setTimeout(() => URL.revokeObjectURL(img.src), 60_000);
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, bytes: blob.size };
}
