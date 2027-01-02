import { isColour } from "./papers";
import { coloursOf, type CardFont, type CloudTemplate, type PhotoSlot, type WordSpec } from "./templates";

// From source, because the website is built without building the shared package first.
import { DEFAULT_CROP, placePhoto, type SlotAdjustment } from "../../../../packages/shared/src/crop";
import { smoothSkin } from "../../../../packages/shared/src/skin";
import { loadLut, tableOf } from "./darkroom";
import { type Edit, isPlain, paint, sharpen, type Table } from "./develop";
import { applyMatrix, toneMatrix, type CloudPhotoFilter, type CloudPhotoLab } from "./tone";

export type { CloudPhotoFilter, CloudPhotoLab };

export const DEFAULT_CLOUD_LAB: CloudPhotoLab = {
  brightness: 0,
  contrast: 0,
  warmth: 0,
  saturation: 0,
  softGlow: 0,
  skin: 0,
};

export interface CloudBranding {
  title: string;
  subtitle: string;
  footerText: string;
  watermarkText?: string;
  /** The event's colour, for brand cards. */
  accent?: string;
  /** The event's logo, from this site, for brand cards. */
  logoUrl?: string | null;
  /** A trial event: the card is stamped "ตัวอย่าง" until the event is opened for real. */
  sample?: boolean;
  /** The free first event: a small "Phodee" at the bottom edge, and nothing across the photos. */
  mark?: boolean;
}

export interface ResizedUpload {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  filename: string;
}

async function decodeToCanvasBitmap(file: Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if ("createImageBitmap" in window) {
    try {
      const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bm, width: bm.width, height: bm.height, cleanup: () => bm.close() };
    } catch {}
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("โหลดรูปไม่สำเร็จ"));
    img.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    cleanup: () => URL.revokeObjectURL(url),
  };
}

export function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("สร้างไฟล์ JPEG ไม่สำเร็จ"))),
      "image/jpeg",
      quality
    );
  });
}

// Client-side resize: 2400px q88 (~400 KB) + 480px q80 thumb (~25 KB)
// "also" may take the full picture for more work before it is let go.
export async function resizeImageForCloud(file: File, maxEdge = 2400, quality = 0.88, also?: (full: HTMLCanvasElement) => Promise<void>): Promise<ResizedUpload> {
  const decoded = await decodeToCanvasBitmap(file);
  try {
    const scale = Math.min(1, maxEdge / Math.max(decoded.width, decoded.height));
    const fw = Math.max(1, Math.round(decoded.width * scale));
    const fh = Math.max(1, Math.round(decoded.height * scale));
    const fullCanvas = document.createElement("canvas");
    fullCanvas.width = fw;
    fullCanvas.height = fh;
    const fctx = fullCanvas.getContext("2d")!;
    fctx.fillStyle = "#FFFFFF";
    fctx.fillRect(0, 0, fw, fh);
    fctx.drawImage(decoded.source, 0, 0, fw, fh);
    const fullBlob = await canvasToJpegBlob(fullCanvas, quality);

    const tScale = Math.min(1, 480 / Math.max(fw, fh));
    const tw = Math.max(1, Math.round(fw * tScale));
    const th = Math.max(1, Math.round(fh * tScale));
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = tw;
    thumbCanvas.height = th;
    const tctx = thumbCanvas.getContext("2d")!;
    tctx.drawImage(fullCanvas, 0, 0, tw, th);
    const thumbBlob = await canvasToJpegBlob(thumbCanvas, 0.8);
    await also?.(fullCanvas);

    return {
      fullBlob,
      thumbBlob,
      width: fw,
      height: fh,
      filename: file.name.replace(/\.[^.]+$/, "") + ".jpg",
    };
  } finally {
    decoded.cleanup();
  }
}

/** The last few pictures stay decoded, so a slider redraws the card without fetching them again. */
const recent = new Map<string, Promise<HTMLImageElement>>();
function loadImageUrl(url: string): Promise<HTMLImageElement> {
  const known = recent.get(url) ?? fetchImage(url);
  recent.delete(url);
  recent.set(url, known);
  known.catch(() => recent.delete(url));
  if (recent.size > 12) recent.delete(recent.keys().next().value!);
  return known;
}

async function fetchImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error(`โหลดรูปไม่สำเร็จ: ${url}`));
    img.src = url;
  });
  return img;
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return { canvas, ctx: canvas.getContext("2d", { willReadFrequently: true })! };
}

/** Fine settings of a card, with their colour table worked out. */
type Fine = { table: Table; sharpen: number };
async function fineOf({ fine, filter }: CardInput): Promise<Fine | null> {
  if (!fine || isPlain(fine)) return null;
  const e = { ...fine, tone: fine.lut ? "original" : filter };
  return { table: tableOf(e, await loadLut(e.lut)), sharpen: e.sharpen };
}

/** A soft light over the photo. `scale`: how large it is beside a full-size card. */
export function glow(canvas: HTMLCanvasElement, amount: number, scale: number) {
  if (amount <= 0) return;
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d")!;
  // Shrinking and enlarging is a blur that every browser supports.
  const radius = Math.max(2, amount / 5) * 1.6 * scale;
  const small = newCanvas(width / radius, height / radius);
  small.ctx.imageSmoothingQuality = "high";
  small.ctx.drawImage(canvas, 0, 0, small.canvas.width, small.canvas.height);
  ctx.save();
  ctx.globalAlpha = Math.min(0.45, (amount / 100) * 0.55);
  ctx.globalCompositeOperation = "screen";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small.canvas, 0, 0, width, height);
  ctx.restore();
}

function drawSlotPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  rect: { x: number; y: number; width: number; height: number },
  at: SlotAdjustment,
  matteBg: string,
  filter: CloudPhotoFilter,
  lab: CloudPhotoLab,
  glowScale = 1,
  fine: Fine | null = null
) {
  ctx.fillStyle = matteBg;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

  const srcW = img.naturalWidth || rect.width;
  const srcH = img.naturalHeight || rect.height;
  const place = placePhoto(srcW, srcH, rect.width, rect.height, at);

  // Only the visible part of the photo goes through colour work, never the paper around it.
  const photo = newCanvas(Math.min(rect.width, place.width), Math.min(rect.height, place.height));
  const { width, height } = photo.canvas;
  photo.ctx.drawImage(img, Math.min(0, place.x), Math.min(0, place.y), place.width, place.height);

  const matrix = fine ? null : toneMatrix(filter, lab);
  if (fine || matrix || lab.skin > 0) {
    const data = photo.ctx.getImageData(0, 0, width, height);
    smoothSkin(data.data, width, height, lab.skin);
    if (matrix) applyMatrix(data.data, matrix);
    if (fine) {
      paint(data.data, fine.table);
      sharpen(data.data, width, height, fine.sharpen * Math.min(1, glowScale));
    }
    photo.ctx.putImageData(data, 0, 0);
  }

  glow(photo.canvas, lab.softGlow, glowScale);

  ctx.drawImage(photo.canvas, rect.x + (rect.width - width) / 2, rect.y + (rect.height - height) / 2);
}

export interface CardInput {
  template: CloudTemplate;
  photoUrls: string[];
  fit: "cover" | "contain";
  /** One for each photo; without it the default crop is used. */
  crops?: Array<SlotAdjustment | undefined>;
  filter: CloudPhotoFilter;
  photoLab: CloudPhotoLab;
  /** Light, colour and sharpness set by hand, on top of the tone. */
  fine?: Edit | null;
  branding: CloudBranding;
  /** Background colour chosen for the card. Without it the frame keeps its own. */
  paper?: string;
}

export async function composeStripInBrowser(params: CardInput): Promise<{ printBlob: Blob; stripBlob: Blob; stripDataUrl: string; printWidth: number; printHeight: number }> {
  const { print, strip } = params.template.plain ? await drawPlain(params) : await drawCard(params);
  if (params.branding.sample) stampSample(print, strip);
  if (params.branding.mark && params.template.plain) markPlain(print, strip);
  const [printBlob, stripBlob] = await Promise.all([canvasToJpegBlob(print, 0.94), canvasToJpegBlob(strip, 0.92)]);
  return { printBlob, stripBlob, stripDataUrl: strip.toDataURL("image/jpeg", 0.78), printWidth: print.width, printHeight: print.height };
}

/** The same card for the screen only, without making the files to send. */
export async function previewCard(params: CardInput): Promise<string> {
  const { strip } = params.template.plain ? await drawPlain(params, 1400) : await drawCard(params);
  if (params.branding.sample) stampSample(strip);
  if (params.branding.mark && params.template.plain) markPlain(strip);
  return strip.toDataURL("image/jpeg", 0.78);
}

/** The same card, small, for choosing between designs. */
export async function smallCard(params: CardInput, height: number): Promise<HTMLCanvasElement> {
  return drawOne(params, height / params.template.height);
}

/** A whole photo has no edge to write on, so the small "Phodee" sits in its corner. */
function markPlain(...canvases: HTMLCanvasElement[]) {
  for (const canvas of new Set(canvases)) {
    const ctx = canvas.getContext("2d")!;
    const size = Math.round(Math.min(canvas.width, canvas.height) / 38);
    ctx.save();
    ctx.font = `600 ${size}px "Anuphan", Arial, sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = size / 3;
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fillText("Phodee", canvas.width - size, canvas.height - size);
    ctx.restore();
  }
}

/** Diagonal "ตัวอย่าง · Phodee" across the whole card, faint enough to see the photo, plain enough not to crop out. */
function stampSample(...canvases: HTMLCanvasElement[]) {
  for (const canvas of new Set(canvases)) {
    const ctx = canvas.getContext("2d")!;
    const { width, height } = canvas;
    const size = Math.round(Math.min(width, height) / 13);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.font = `700 ${size}px "Anuphan", "IBM Plex Sans Thai", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(2, size / 22);
    ctx.strokeStyle = "rgba(11, 27, 43, 0.16)";
    ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
    const reach = Math.hypot(width, height);
    for (let y = -reach / 2; y <= reach / 2; y += size * 4.2) {
      ctx.strokeText("ตัวอย่าง · Phodee", 0, y, reach);
      ctx.fillText("ตัวอย่าง · Phodee", 0, y, reach);
    }
    ctx.restore();
  }
}

/** The whole photo in its own shape. Colour and zoom still apply; nothing is written on it. */
async function drawPlain(params: CardInput, maxEdge = Infinity): Promise<{ print: HTMLCanvasElement; strip: HTMLCanvasElement }> {
  const { template, photoUrls, crops = [], filter, photoLab } = params;
  const [img, fine] = await Promise.all([loadImageUrl(photoUrls[0]), fineOf(params)]);
  const at = { ...(crops[0] || DEFAULT_CROP), fit: "cover" as const };
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const strip = newCanvas(img.naturalWidth * scale, img.naturalHeight * scale);
  const { width, height } = strip.canvas;
  drawSlotPhoto(strip.ctx, img, { x: 0, y: 0, width, height }, at, "#FFFFFF", filter, photoLab, Math.min(width, height) / 1000, fine);
  if (maxEdge < Infinity) return { print: strip.canvas, strip: strip.canvas };

  // Borderless paper is 6×4, so other shapes lose a little at the edges in print only.
  const wide = width >= height;
  const print = newCanvas(wide ? template.width : template.height, wide ? template.height : template.width);
  const place = placePhoto(width, height, print.canvas.width, print.canvas.height, DEFAULT_CROP);
  print.ctx.imageSmoothingQuality = "high";
  print.ctx.drawImage(strip.canvas, place.x, place.y, place.width, place.height);
  return { print: print.canvas, strip: strip.canvas };
}

const FONTS: Record<CardFont, [weight: number, stack: string]> = {
  serif: [500, '"Cormorant Garamond", "Noto Serif Thai", Georgia, serif'],
  sans: [600, '"Anuphan", "Leelawadee UI", Tahoma, sans-serif'],
  script: [700, '"Charm", "Noto Serif Thai", cursive'],
  display: [400, '"Chonburi", "Noto Serif Thai", serif'],
  hand: [600, '"Mali", "Anuphan", cursive'],
};
const fontOf = (font: CardFont, size: number) => `${FONTS[font][0]} ${size}px ${FONTS[font][1]}`;

/** Where a title breaks in two: at the space nearest its middle. */
function halves(text: string): string[] {
  const spaces = [...text.matchAll(/\s+/g)].map((m) => m.index);
  if (!spaces.length) return [text];
  const at = spaces.reduce((best, i) => (Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2) ? i : best));
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}

function write(ctx: CanvasRenderingContext2D, raw: string, spec: WordSpec, ink: string) {
  const text = raw.trim();
  if (!text) return;
  const fit = (lines: string[], size: number) => {
    ctx.font = fontOf(spec.font, size);
    return Math.min(size, (size * spec.width) / Math.max(...lines.map((l) => ctx.measureText(l).width)));
  };
  ctx.save();
  let lines = [text];
  let size = fit(lines, spec.size);
  if (spec.twoLines && size < spec.size * 0.72) {
    const two = halves(text);
    const smaller = fit(two, spec.size * 0.58);
    if (two.length === 2 && smaller > size) [lines, size] = [two, smaller];
  }
  ctx.font = fontOf(spec.font, size);
  ctx.fillStyle = spec.colour || (ink === "#FFFFFF" && spec.onDark) || ink;
  ctx.textAlign = spec.align || "center";
  ctx.textBaseline = "alphabetic";
  ctx.translate(spec.x, spec.y);
  if (spec.turn) ctx.rotate((spec.turn * Math.PI) / 180);
  const gap = size * 1.28;
  // Thai letters stand about 0.6 of the size above the line, with marks over that.
  lines.forEach((line, i) => ctx.fillText(line, 0, size * 0.3 + (i - (lines.length - 1) / 2) * gap));
  ctx.restore();
}

/** Drawings by design and colour. They are tiny files made here, so nothing is fetched. */
const drawings = new Map<string, Promise<HTMLImageElement>>();
function drawing(key: string, t: CloudTemplate, body: string): Promise<HTMLImageElement> {
  const known = drawings.get(key);
  if (known) return known;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${t.width}" height="${t.height}" viewBox="0 0 ${t.width} ${t.height}">${body}</svg>`;
  const made = fetchImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  drawings.set(key, made);
  if (drawings.size > 60) drawings.delete(drawings.keys().next().value!);
  return made;
}

function shapeOf(ctx: CanvasRenderingContext2D, { arch, round = 0 }: PhotoSlot, x: number, y: number, w: number, h: number, scale: number) {
  ctx.beginPath();
  if (arch) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w / 2);
    ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else if (round) ctx.roundRect(x, y, w, h, round * scale);
  else ctx.rect(x, y, w, h);
}

/** One card at any size: paper, the drawing under the photos, the photos, the drawing over them, then the words. */
async function drawOne(params: CardInput, scale = 1): Promise<HTMLCanvasElement> {
  const { template: t, photoUrls, fit, crops = [], filter, photoLab, branding } = params;
  const { width, height } = t;
  const { canvas, ctx } = newCanvas(width * scale, height * scale);
  ctx.imageSmoothingQuality = "high";
  const fine = await fineOf(params);
  if (t.plain) {
    drawSlotPhoto(ctx, await loadImageUrl(photoUrls[0]), { x: 0, y: 0, width: canvas.width, height: canvas.height }, crops[0] || DEFAULT_CROP, "#FFFFFF", filter, photoLab, scale, fine);
    return canvas;
  }
  const { paper, ink } = coloursOf(t, isColour(params.paper) ? params.paper : "", isColour(branding.accent) ? branding.accent : "");
  // A logo that cannot be opened leaves the words to carry the card.
  const logo = t.logo && branding.logoUrl ? await loadImageUrl(branding.logoUrl).catch(() => null) : null;
  const words = (logo && t.besideLogo) || t.words!;
  const said = { title: branding.title || "", date: branding.subtitle || "", thanks: branding.footerText || "" };
  const credit = [(branding.watermarkText || "").trim(), branding.mark && "Phodee"].filter(Boolean).join(" · ");
  const layer = (when: "under" | "over") => (t[when] ? drawing(`${t.id} ${when} ${paper}`, t, t[when]({ paper, ink })) : null);
  // Canvas does not trigger font loading, so ask for the exact faces the card uses.
  const [under, over, ...photos] = await Promise.all([
    layer("under"),
    layer("over"),
    ...t.slots.map((_, i) => loadImageUrl(photoUrls[i % photoUrls.length])),
    ...(["title", "date", "thanks"] as const).map((k) => document.fonts?.load(fontOf(words[k].font, 40), said[k] || "ก").then(() => null, () => null)),
    document.fonts?.load(fontOf("sans", 40), credit || "ก").then(() => null, () => null),
  ]);

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (under) ctx.drawImage(under, 0, 0, canvas.width, canvas.height);
  t.slots.forEach((slot, i) => {
    const [w, h] = [slot.width * scale, slot.height * scale];
    // Drawn on its own first, so a tilted or arched photo keeps its colours and crop.
    const one = newCanvas(w, h);
    const at = { ...(crops[i % photoUrls.length] || DEFAULT_CROP), fit };
    drawSlotPhoto(one.ctx, photos[i]!, { x: 0, y: 0, width: one.canvas.width, height: one.canvas.height }, at, paper, filter, photoLab, scale, fine);
    ctx.save();
    ctx.translate(slot.x * scale + w / 2, slot.y * scale + h / 2);
    if (slot.turn) ctx.rotate((slot.turn * Math.PI) / 180);
    shapeOf(ctx, slot, -w / 2, -h / 2, w, h, scale);
    ctx.clip();
    ctx.drawImage(one.canvas, -w / 2, -h / 2, w, h);
    ctx.restore();
  });
  if (over) ctx.drawImage(over, 0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(scale, scale);
  if (logo) {
    const at = t.logo!;
    const s = Math.min(at.width / logo.naturalWidth, at.height / logo.naturalHeight);
    const [w, h] = [logo.naturalWidth * s, logo.naturalHeight * s];
    // Beside the words the logo keeps to the edge; above them it is in the middle.
    ctx.drawImage(logo, t.width > t.height ? at.x : at.x + (at.width - w) / 2, at.y + (at.height - h) / 2, w, h);
  }
  for (const k of ["title", "date", "thanks"] as const) write(ctx, said[k], words[k], ink);
  ctx.globalAlpha = 0.75;
  write(ctx, credit, { x: width / 2, y: height - 30, width: width * 0.6, size: t.pair ? 19 : 24, font: "sans" }, ink);
  ctx.restore();
  return canvas;
}

/** The guest's card, and the sheet to print: strips go on it in pairs, to be cut apart. */
async function drawCard(params: CardInput): Promise<{ print: HTMLCanvasElement; strip: HTMLCanvasElement }> {
  const strip = await drawOne(params);
  if (!params.template.pair) return { print: strip, strip };
  const print = newCanvas(strip.width * 2, strip.height);
  print.ctx.drawImage(strip, 0, 0);
  print.ctx.drawImage(strip, strip.width, 0);
  return { print: print.canvas, strip };
}

export function generateShortUuid(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}`;
}
