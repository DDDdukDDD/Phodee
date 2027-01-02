// Finds faces and turns each into 128 numbers, all inside the browser. YuNet (MIT) + SFace (Apache 2.0), see public/faces.
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

const S = 640;
/** Where the eyes, nose and mouth sit in the small picture the model knows. */
const MEAN = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
/** Two sizes of the same model, and their numbers can be compared with each other. The full one reads a face many times
    faster; the light one is half the download, for a guest's phone that reads a single face. */
const FULL = ["/faces/sface16.onnx", 19_480_000] as const;
const LIGHT = ["/faces/sface8.onnx", 9_900_000] as const;

export interface Face {
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
  pts: number[][];
  v: number[];
}
type Seen = Omit<Face, "v">;
type Canvas = OffscreenCanvas | HTMLCanvasElement;
type Pen = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

let det: ort.InferenceSession;
let rec: ort.InferenceSession;
let loading: Promise<void> | null = null;

async function get(url: string, came: (bytes: number) => void): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  if (!r.body) return r.arrayBuffer();
  const parts: Uint8Array[] = [];
  const reader = r.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    came(value.length);
  }
  return new Blob(parts as BlobPart[]).arrayBuffer();
}

/** Fetches the reader once; `onPart` gets 0 to 1 on the way. */
export function load(onPart?: (part: number) => void, light = false): Promise<void> {
  return (loading ??= (async () => {
    const FILES = [[wasmUrl, 14_850_000], light ? LIGHT : FULL, ["/faces/yunet.onnx", 233_000]] as const;
    let have = 0;
    const all = FILES.reduce((t, f) => t + f[1], 0);
    const [wasm, face, find] = await Promise.all(FILES.map(([url]) => get(url, (n) => onPart?.(Math.min(0.99, (have += n) / all)))));
    ort.env.wasm.wasmBinary = wasm;
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    const how: ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"], logSeverityLevel: 3 };
    det = await ort.InferenceSession.create(find, how);
    rec = await ort.InferenceSession.create(face, how);
    onPart?.(1);
  })().catch((err) => {
    // A lost line: the next try starts again.
    loading = null;
    throw err;
  }));
}

const canvas = (w: number, h: number): [Canvas, Pen] => {
  const c: Canvas = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : new OffscreenCanvas(w, h);
  return [c, (c as HTMLCanvasElement).getContext("2d", { willReadFrequently: true })!];
};

async function look(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, min: number): Promise<Seen[]> {
  const k = S / Math.max(sw, sh);
  const [, x] = canvas(S, S);
  x.drawImage(img, sx, sy, sw, sh, 0, 0, sw * k, sh * k);
  const p = x.getImageData(0, 0, S, S).data;
  const n = S * S;
  const a = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    a[i] = p[i * 4 + 2];
    a[n + i] = p[i * 4 + 1];
    a[2 * n + i] = p[i * 4];
  }
  const o = await det.run({ [det.inputNames[0]]: new ort.Tensor("float32", a, [1, 3, S, S]) });
  const out: Seen[] = [];
  for (const s of [8, 16, 32]) {
    const [c, b, bb, kp] = ["cls_", "obj_", "bbox_", "kps_"].map((t) => o[t + s].data as Float32Array);
    const W = S / s;
    for (let i = 0; i < c.length; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, c[i])) * Math.min(1, Math.max(0, b[i])));
      if (score < min) continue;
      const row = Math.floor(i / W);
      const w = Math.exp(bb[i * 4 + 2]) * s;
      const h = Math.exp(bb[i * 4 + 3]) * s;
      const cx = ((i % W) + bb[i * 4]) * s;
      const cy = (row + bb[i * 4 + 1]) * s;
      const pts = [0, 1, 2, 3, 4].map((j) => [((kp[i * 10 + j * 2] + (i % W)) * s) / k + sx, ((kp[i * 10 + j * 2 + 1] + row) * s) / k + sy]);
      out.push({ score, x: (cx - w / 2) / k + sx, y: (cy - h / 2) / k + sy, w: w / k, h: h / k, pts });
    }
  }
  return out;
}

const overlap = (a: Seen, b: Seen) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w <= 0 || h <= 0 ? 0 : (w * h) / Math.min(a.w * a.h, b.w * b.h);
};
const keep = (l: Seen[]) => {
  const r: Seen[] = [];
  for (const f of l.sort((a, b) => b.score - a.score)) if (!r.some((g) => overlap(f, g) > 0.45)) r.push(f);
  return r;
};

/** The face turned upright and cut to the 112 px the model knows, then read. */
async function numbers(img: CanvasImageSource, pts: number[][]): Promise<number[]> {
  const mid = (l: number[][], j: number) => l.reduce((t, p) => t + p[j], 0) / 5;
  const [mx, my, ux, uy] = [mid(pts, 0), mid(pts, 1), mid(MEAN, 0), mid(MEAN, 1)];
  let a = 0;
  let b = 0;
  let d = 0;
  pts.forEach(([x, y], i) => {
    const [px, py, qx, qy] = [x - mx, y - my, MEAN[i][0] - ux, MEAN[i][1] - uy];
    a += px * qx + py * qy;
    b += px * qy - py * qx;
    d += px * px + py * py;
  });
  a /= d;
  b /= d;
  const [, pen] = canvas(112, 112);
  pen.imageSmoothingQuality = "high";
  pen.setTransform(a, b, -b, a, ux - a * mx + b * my, uy - b * mx - a * my);
  pen.drawImage(img, 0, 0);
  const p = pen.getImageData(0, 0, 112, 112).data;
  const n = 112 * 112;
  const t = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    t[i] = p[i * 4];
    t[n + i] = p[i * 4 + 1];
    t[2 * n + i] = p[i * 4 + 2];
  }
  const o = await rec.run({ [rec.inputNames[0]]: new ort.Tensor("float32", t, [1, 3, 112, 112]) });
  const v = Array.from(o[rec.outputNames[0]].data as Float32Array);
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
}

/** Every face clear enough to be recognised. Places are parts of the picture, 0 to 1. */
export async function readFaces(file: Blob, longest = 2400): Promise<Face[]> {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const W = Math.round(bitmap.width * k);
  const H = Math.round(bitmap.height * k);
  let img: ImageBitmap | Canvas = bitmap;
  if (k < 1) {
    const [c, x] = canvas(W, H);
    x.imageSmoothingQuality = "high";
    x.drawImage(bitmap, 0, 0, W, H);
    img = c;
    bitmap.close();
  }
  const min = 0.8;
  let l = await look(img, 0, 0, W, H, 0.45);
  // Looking closer costs four more passes: only when a face here is small or unsure, or none was seen.
  const far = !l.length || l.some((f) => f.w < Math.max(W, H) * 0.035 || f.score < min);
  l = l.filter((f) => f.score >= min);
  if (far && Math.max(W, H) > 900) {
    const w = Math.round(W * 0.58);
    const h = Math.round(H * 0.58);
    for (const [x, y] of [[0, 0], [W - w, 0], [0, H - h], [W - w, H - h]]) l.push(...(await look(img, x, y, w, h, min)));
  }
  const smallest = Math.max(24, 45 * Math.min(1, Math.max(W, H) / 2400));
  const out: Face[] = [];
  for (const f of keep(l).filter((g) => Math.min(g.w, g.h) >= smallest)) out.push({ ...f, x: f.x / W, y: f.y / H, w: f.w / W, h: f.h / H, v: await numbers(img, f.pts) });
  if (img === bitmap) bitmap.close();
  return out;
}
