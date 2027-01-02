import { TONES, toneById } from "../../../../packages/shared/src/tone";

/** How one photo is developed. The original file is never changed: this is kept beside it. */
export interface Edit {
  tone: string;
  /** The studio's own look file, by id, and how strongly it is used (0..100). */
  lut: string;
  strength: number;
  /** In stops, -2..2. The rest are -100..100, sharpen 0..100. */
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  temp: number;
  tint: number;
  saturation: number;
  sharpen: number;
  /** Degrees, -15..15, and quarter turns clockwise. */
  angle: number;
  turn: 0 | 1 | 2 | 3;
  /** Width over height; 0 keeps the photo's own shape. */
  ratio: number;
  /** 1..3, and where in the room that leaves: -1..1 each way. */
  zoom: number;
  x: number;
  y: number;
}
export const PLAIN: Edit = { tone: "original", lut: "", strength: 100, exposure: 0, contrast: 0, highlights: 0, shadows: 0, temp: 0, tint: 0, saturation: 0, sharpen: 0, angle: 0, turn: 0, ratio: 0, zoom: 1, x: 0, y: 0 };
const SHAPE = ["angle", "turn", "ratio", "zoom", "x", "y"] as const;
const LIMITS: Partial<Record<keyof Edit, [number, number]>> = { strength: [0, 100], exposure: [-2, 2], sharpen: [0, 100], angle: [-15, 15], zoom: [1, 3], x: [-1, 1], y: [-1, 1] };
export const LUT_ID = /^lut-[a-f0-9]{12}$/;

/** Anything from outside becomes a whole, safe edit. */
export function cleanEdit(raw: unknown): Edit {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...PLAIN };
  for (const k of Object.keys(PLAIN) as (keyof Edit)[]) {
    if (k === "tone") out.tone = TONES.some((t) => t.id === r.tone) ? r.tone : "original";
    else if (k === "lut") out.lut = typeof r.lut === "string" && LUT_ID.test(r.lut) ? r.lut : "";
    else if (typeof r[k] === "number" && Number.isFinite(r[k])) {
      const v = r[k] as number;
      if (k === "turn") out.turn = (((Math.round(v) % 4) + 4) % 4) as Edit["turn"];
      else if (k === "ratio") out.ratio = v >= 0.3 && v <= 3.4 ? v : 0;
      else {
        const [lo, hi] = LIMITS[k] ?? [-100, 100];
        out[k] = Math.min(hi, Math.max(lo, v));
      }
    }
  }
  return out as unknown as Edit;
}
/** Colour only: what may be used on other photos. Turning and cropping belong to one picture. */
export const colourOf = (e: Edit): Edit => ({ ...e, ...Object.fromEntries(SHAPE.map((k) => [k, PLAIN[k]])) });
export const shapeOf = (e: Edit): Partial<Edit> => Object.fromEntries(SHAPE.map((k) => [k, e[k]]));
export const plainShape = (e: Edit) => !e.turn && !e.angle && !e.ratio && e.zoom === 1;
export const plainColour = (e: Edit) => e.tone === "original" && (!e.lut || !e.strength) && !e.exposure && !e.contrast && !e.highlights && !e.shadows && !e.temp && !e.tint && !e.saturation;
export const isPlain = (e: Edit) => plainShape(e) && plainColour(e) && !e.sharpen;

/** A colour table: N steps each way, red fastest, 0..1. */
export const N = 33;
export type Table = Float32Array;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Reads one colour out of a table, mixing the nearest steps. */
export function look(t: Table, r: number, g: number, b: number, out: number[] | Float32Array, n = N): void {
  const [x, y, z] = [clamp(r) * (n - 1), clamp(g) * (n - 1), clamp(b) * (n - 1)];
  const [i, j, k] = [Math.min(n - 2, x | 0), Math.min(n - 2, y | 0), Math.min(n - 2, z | 0)];
  const [fx, fy, fz] = [x - i, y - j, z - k];
  const at = (i + j * n + k * n * n) * 3;
  const [dx, dy, dz] = [3, n * 3, n * n * 3];
  for (let c = 0; c < 3; c++) {
    const p = at + c;
    const a = (t[p] * (1 - fx) + t[p + dx] * fx) * (1 - fy) + (t[p + dy] * (1 - fx) + t[p + dy + dx] * fx) * fy;
    const q = (t[p + dz] * (1 - fx) + t[p + dz + dx] * fx) * (1 - fy) + (t[p + dz + dy] * (1 - fx) + t[p + dz + dy + dx] * fx) * fy;
    out[c] = a * (1 - fz) + q * fz;
  }
}

/** All the colour work of an edit in one table, so a photo of any size costs one pass. */
export function bake(e: Edit, lut: Table | null): Table {
  const t = new Float32Array(N * N * N * 3);
  const gain = 2 ** e.exposure;
  const wb = [1 + 0.5 * (e.temp / 100) + 0.1 * (e.tint / 100), 1 - 0.25 * (e.tint / 100), 1 - 0.5 * (e.temp / 100) + 0.1 * (e.tint / 100)];
  // White balance must not make the photo lighter or darker.
  const even = 0.2126 * wb[0] + 0.7152 * wb[1] + 0.0722 * wb[2];
  const [hi, lo, con, sat] = [e.highlights / 100, e.shadows / 100, e.contrast / 100, 1 + e.saturation / 100];
  const m = [...toneById(e.tone).matrix];
  const mix = lut ? e.strength / 100 : 0;
  const px = new Float32Array(3);
  const got = new Float32Array(3);
  let p = 0;
  for (let b = 0; b < N; b++)
    for (let g = 0; g < N; g++)
      for (let r = 0; r < N; r++) {
        px[0] = r / (N - 1);
        px[1] = g / (N - 1);
        px[2] = b / (N - 1);
        for (let c = 0; c < 3; c++) {
          let v = (toLinear(px[c]) * wb[c]) / even;
          // Brighter rolls off towards white instead of cutting, so faces and dresses keep detail.
          v = gain > 1 ? 1 - (1 - clamp(v)) ** gain : v * gain;
          px[c] = toScreen(clamp(v));
        }
        const y = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2];
        const y2 = y + lo * (lo > 0 ? 1.6 : 0.9) * y * (1 - y) ** 3 + hi * (hi > 0 ? 0.9 : 1.6) * (1 - y) * y ** 3;
        const k = y > 0.001 ? y2 / y : 1;
        for (let c = 0; c < 3; c++) {
          let v = clamp(px[c] * k);
          v += con * 0.8 * (v * v * (3 - 2 * v) - v);
          px[c] = v;
        }
        const grey = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2];
        for (let c = 0; c < 3; c++) px[c] = grey + (px[c] - grey) * sat;
        const [R, G, B] = px;
        for (let c = 0; c < 3; c++) px[c] = clamp(m[c * 4] * R + m[c * 4 + 1] * G + m[c * 4 + 2] * B + m[c * 4 + 3] / 255);
        if (lut && mix) {
          look(lut, px[0], px[1], px[2], got);
          for (let c = 0; c < 3; c++) px[c] = clamp(px[c] + (got[c] - px[c]) * mix);
        }
        t[p++] = px[0];
        t[p++] = px[1];
        t[p++] = px[2];
      }
  return t;
}

/** Puts a table on canvas pixels (r, g, b, a). Written out flat: this runs on millions of pixels. */
export function paint(d: Uint8ClampedArray, t: Table): void {
  const s = (N - 1) / 255;
  const dy = N * 3;
  const dz = N * N * 3;
  for (let i = 0; i < d.length; i += 4) {
    const x = d[i] * s;
    const y = d[i + 1] * s;
    const z = d[i + 2] * s;
    const a = x >= N - 1 ? N - 2 : x | 0;
    const b = y >= N - 1 ? N - 2 : y | 0;
    const c = z >= N - 1 ? N - 2 : z | 0;
    const fx = x - a;
    const fy = y - b;
    const fz = z - c;
    const p = (a + b * N + c * N * N) * 3;
    // The cube is cut in six: four corners are enough, and greys stay exactly grey.
    let q: number, r: number, w0: number, w1: number, w2: number, w3: number;
    if (fx >= fy) {
      if (fy >= fz) (q = 3), (r = 3 + dy), (w0 = 1 - fx), (w1 = fx - fy), (w2 = fy - fz), (w3 = fz);
      else if (fx >= fz) (q = 3), (r = 3 + dz), (w0 = 1 - fx), (w1 = fx - fz), (w2 = fz - fy), (w3 = fy);
      else (q = dz), (r = 3 + dz), (w0 = 1 - fz), (w1 = fz - fx), (w2 = fx - fy), (w3 = fy);
    } else if (fz >= fy) (q = dz), (r = dy + dz), (w0 = 1 - fz), (w1 = fz - fy), (w2 = fy - fx), (w3 = fx);
    else if (fz >= fx) (q = dy), (r = dy + dz), (w0 = 1 - fy), (w1 = fy - fz), (w2 = fz - fx), (w3 = fx);
    else (q = dy), (r = 3 + dy), (w0 = 1 - fy), (w1 = fy - fx), (w2 = fx - fz), (w3 = fz);
    const last = p + 3 + dy + dz;
    for (let k = 0; k < 3; k++) d[i + k] = (t[p + k] * w0 + t[p + q + k] * w1 + t[p + r + k] * w2 + t[last + k] * w3) * 255;
  }
}

/** Sharpens by brightness only, so edges get no coloured rims. `amount` is 0..100. */
export function sharpen(d: Uint8ClampedArray, w: number, h: number, amount: number): void {
  if (!amount || w < 3 || h < 3) return;
  const y = new Float32Array(w * h);
  for (let i = 0, p = 0; p < y.length; i += 4, p++) y[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const k = (amount / 100) * 1.4;
  for (let r = 1; r < h - 1; r++)
    for (let c = 1; c < w - 1; c++) {
      const p = r * w + c;
      const soft = (4 * y[p] + 2 * (y[p - 1] + y[p + 1] + y[p - w] + y[p + w]) + y[p - w - 1] + y[p - w + 1] + y[p + w - 1] + y[p + w + 1]) / 16;
      const more = (y[p] - soft) * k;
      // Small differences are grain from a dark room, not detail.
      if (more > -0.8 && more < 0.8) continue;
      const i = p * 4;
      d[i] += more;
      d[i + 1] += more;
      d[i + 2] += more;
    }
}

/** What part of a photo is kept: the size of the frame, and its centre counted from the photo's middle. */
export function frame(w: number, h: number, e: Edit) {
  const [W, H] = e.turn % 2 ? [h, w] : [w, h];
  const R = e.ratio || W / H;
  const a = (e.angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(Math.abs(a)), Math.sin(Math.abs(a))];
  // The largest frame that fits inside the tilted photo, so no empty corner ever shows.
  const fw = Math.min(W / (cos + sin / R), H / (sin + cos / R)) / e.zoom;
  const fh = fw / R;
  const roomX = Math.max(0, W / 2 - (fw * cos + fh * sin) / 2);
  const roomY = Math.max(0, H / 2 - (fw * sin + fh * cos) / 2);
  return { W, H, fw, fh, roomX, roomY, cx: e.x * roomX, cy: e.y * roomY, rad: a };
}

/** Reads a .cube file into our own table size. Throws with words for the person who chose the file. */
export function readCube(text: string): { name: string; table: Table } {
  let name = "";
  let n3 = 0;
  let n1 = 0;
  let lo = [0, 0, 0];
  let hi = [1, 1, 1];
  const v: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === "#") continue;
    const word = line.split(/\s+/);
    const key = word[0].toUpperCase();
    if (key === "TITLE") name = line.slice(5).trim().replace(/^"|"$/g, "").trim();
    else if (key === "LUT_3D_SIZE") n3 = Number(word[1]);
    else if (key === "LUT_1D_SIZE") n1 = Number(word[1]);
    else if (key === "DOMAIN_MIN") lo = word.slice(1, 4).map(Number);
    else if (key === "DOMAIN_MAX") hi = word.slice(1, 4).map(Number);
    else if (/^[-+.\d]/.test(line)) v.push(Number(word[0]), Number(word[1]), Number(word[2]));
  }
  const n = n3 || n1;
  const want = (n3 ? n3 ** 3 : n1) * 3;
  if (!(n >= 2 && n <= (n3 ? 129 : 65536)) || v.length < want) throw new Error("ไฟล์นี้อ่านไม่ได้ ใช้ไฟล์ LUT นามสกุล .cube");
  for (let i = 0; i < want; i++) if (!Number.isFinite(v[i])) throw new Error("ไฟล์นี้อ่านไม่ได้ ใช้ไฟล์ LUT นามสกุล .cube");
  const src = Float32Array.from(v.slice(0, want));
  const out = new Float32Array(N * N * N * 3);
  const got = new Float32Array(3);
  const into = (x: number, c: number) => clamp((x - lo[c]) / (hi[c] - lo[c] || 1));
  let p = 0;
  for (let b = 0; b < N; b++)
    for (let g = 0; g < N; g++)
      for (let r = 0; r < N; r++) {
        const at = [r, g, b].map((x, c) => into(x / (N - 1), c));
        if (n3) look(src, at[0], at[1], at[2], got, n3);
        else
          for (let c = 0; c < 3; c++) {
            const x = at[c] * (n1 - 1);
            const i = Math.min(n1 - 2, x | 0);
            got[c] = src[i * 3 + c] * (1 - x + i) + src[i * 3 + 3 + c] * (x - i);
          }
        for (let c = 0; c < 3; c++) out[p++] = clamp(got[c]);
      }
  return { name, table: out };
}

/** How a look is kept: two bytes a number, always the same length. */
export const LUT_BYTES = N * N * N * 3 * 2;
export const packTable = (t: Table) => Uint16Array.from(t, (v) => Math.round(v * 65535));
export const openTable = (b: ArrayBuffer): Table => Float32Array.from(new Uint16Array(b), (v) => v / 65535);
