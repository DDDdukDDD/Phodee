import { bouquet, BLUSH, CREAM, ROSE } from "./florals";
import { inkOn } from "./papers";

export interface SlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Where a photo goes, and the shape it is cut to. */
export interface PhotoSlot extends SlotRect {
  round?: number;
  /** A round top, like a doorway. */
  arch?: boolean;
  /** Degrees, around the middle of the photo. */
  turn?: number;
}
export type CardFont = "serif" | "sans" | "script" | "display" | "hand";
/** One piece of writing. It shrinks to its width, and a long one may take two lines. */
export interface WordSpec {
  /** The left edge, the middle or the right edge, by `align`. */
  x: number;
  /** The middle of the line. */
  y: number;
  width: number;
  size: number;
  font: CardFont;
  align?: "left" | "center" | "right";
  /** Its own colour, whatever the card's; `onDark` only on a dark card. */
  colour?: string;
  onDark?: string;
  twoLines?: boolean;
  turn?: number;
}
export interface CardWords {
  title: WordSpec;
  date: WordSpec;
  thanks: WordSpec;
}
export interface Colours {
  paper: string;
  /** Dark on a light card, white on a dark one. */
  ink: string;
}

export interface CloudTemplate {
  id: string;
  name: string;
  /** One card, as the guest gets it. */
  width: number;
  height: number;
  /** Two of the same card on one 4×6 sheet, to be cut apart. */
  pair?: boolean;
  photosRequired: number;
  /** Its own background colour, until another is chosen. */
  paper: string;
  slots: PhotoSlot[];
  words?: CardWords;
  /** SVG drawn under and over the photos. */
  under?: (c: Colours) => string;
  over?: (c: Colours) => string;
  /** The photo itself in its own shape: no frame or words on it. */
  plain?: boolean;
  /** In the event's own colour, with its logo here; `words` is for a card without a logo, `besideLogo` for one with. */
  logo?: SlotRect;
  besideLogo?: CardWords;
}

const GOLD = "#C4A476";
const strip = { width: 600, height: 1800, pair: true } as const;
const tall = { width: 1200, height: 1800 } as const;
const wide = { width: 1800, height: 1200 } as const;
/** Photos of one size down a strip. */
const down = (ys: number[], slot: Omit<PhotoSlot, "y">): PhotoSlot[] => ys.map((y) => ({ ...slot, y }));
const words = (title: Partial<WordSpec> & { y: number }, date: Partial<WordSpec> & { y: number }, thanks: Partial<WordSpec> & { y: number }, all: Pick<WordSpec, "x" | "width">): CardWords => ({
  title: { ...all, size: 70, font: "serif", twoLines: true, ...title },
  date: { ...all, size: 30, font: "sans", ...date },
  thanks: { ...all, size: 26, font: "sans", ...thanks },
});
const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const box = (x: number, y: number, w: number, h: number, more: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${more}/>`;
const put = (x: number, y: number, body: string, turn = 0, sx = 1, sy = sx) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${sx} ${sy})">${body}</g>`;
const doorway = ({ x, y, width: w, height: h }: SlotRect, out: number) =>
  `M${x - out} ${y + h + out}V${y + w / 2}A${w / 2 + out} ${w / 2 + out} 0 0 1 ${x + w + out} ${y + w / 2}V${y + h + out}Z`;
const heart = "M0 34C-52 -4 -42 -42 -18 -42C-8 -42 0 -34 0 -24C0 -34 8 -42 18 -42C42 -42 52 -4 0 34Z";
const spark = "M0 -30C3 -8 8 -3 30 0C8 3 3 8 0 30C-3 8 -8 3 -30 0C-8 -3 -3 -8 0 -30Z";
const burst = (points: number, r: number, inner: number) =>
  `M${range(points * 2).map((i) => { const d = i % 2 ? inner : r; const a = (i * Math.PI) / points; return `${(Math.sin(a) * d).toFixed(1)} ${(-Math.cos(a) * d).toFixed(1)}`; }).join("L")}Z`;

const ARCHES = down([74, 556, 1038], { x: 80, width: 440, height: 430, arch: true });
const PRINTS = [
  { x: 85, y: 70, turn: -4 },
  { x: 85, y: 540, turn: 3 },
  { x: 85, y: 1010, turn: -2.5 },
].map((p) => ({ ...p, width: 430, height: 350 }));
const POP = down([104, 540, 976], { x: 58, width: 476, height: 386, round: 40 });
const DOOR = { x: 170, y: 120, width: 860, height: 1230, arch: true };

export const CLOUD_TEMPLATES: CloudTemplate[] = [
  { id: "plain", name: "ไม่มีกรอบ", ...wide, photosRequired: 1, paper: "#FFFFFF", slots: [], plain: true },
  {
    id: "arch-strip", name: "ซุ้มโค้ง 3 รูป", ...strip, photosRequired: 3, paper: "#F4EDE2", slots: ARCHES,
    words: words({ y: 1580, size: 80, font: "script" }, { y: 1668 }, { y: 1714, size: 24 }, { x: 300, width: 500 }),
    over: () => ARCHES.map((s) => `<path d="${doorway(s, 13)}" fill="none" stroke="${GOLD}" stroke-width="3"/>`).join("") + [[52, 110], [548, 110], [52, 592], [548, 592], [52, 1074], [548, 1074]].map(([x, y]) => put(x, y, `<path d="${spark}" fill="${GOLD}"/>`, 0, 0.8)).join(""),
  },
  {
    id: "film-strip", name: "ฟิล์ม 4 รูป", ...strip, photosRequired: 4, paper: "#141414",
    slots: down([44, 402, 760, 1118], { x: 78, width: 444, height: 338, round: 6 }),
    words: words({ y: 1592, size: 64, font: "sans" }, { y: 1664, onDark: "#F2A93B" }, { y: 1712, size: 24 }, { x: 300, width: 430 }),
    under: ({ ink }) => range(30).map((i) => [20, 550].map((x) => box(x, 14 + i * 60, 30, 38, `rx="8" fill="${ink}" opacity=".88"`)).join("")).join(""),
    over: ({ ink }) => `<g font-family="Arial, sans-serif" font-weight="700" font-size="24" fill="${ink === "#FFFFFF" ? "#F2A93B" : "#A85B00"}">${["1", "1A", "2", "2A"].map((t, i) => `<path d="M${96 + i * 112} 1486l14 9l-14 9z"/><text x="${118 + i * 112}" y="1504">${t}</text>`).join("")}</g>`,
  },
  {
    id: "bold-strip", name: "เต็มขอบ 3 รูป", ...strip, photosRequired: 3, paper: "#B5533C",
    slots: down([0, 472, 944], { x: 0, width: 600, height: 460 }),
    words: words({ y: 1530, size: 86, font: "display" }, { y: 1654, size: 32 }, { y: 1708, size: 24 }, { x: 300, width: 530 }),
  },
  {
    id: "garden-strip", name: "ช่อดอกไม้ 3 รูป", ...strip, photosRequired: 3, paper: "#FBF1EE",
    slots: down([92, 544, 996], { x: 56, width: 488, height: 424, round: 26 }),
    words: words({ y: 1560, size: 84, font: "script" }, { y: 1650 }, { y: 1702, size: 24 }, { x: 300, width: 430 }),
    over: () => put(-14, -12, bouquet(23), 0, 0.68) + put(612, 1024, bouquet(59, CREAM, BLUSH, ROSE), 0, -0.46, -0.46) + put(-10, 1448, bouquet(31, CREAM, BLUSH, BLUSH), 0, 0.42, -0.42) + put(612, 1812, bouquet(47), 0, -0.34),
  },
  {
    id: "pop-strip", name: "ป๊อป 3 รูป", ...strip, photosRequired: 3, paper: "#FFC9D6", slots: POP,
    words: words({ y: 1470, size: 76, font: "hand" }, { y: 1572, size: 30, colour: "#1A1917" }, { y: 1644, size: 26, font: "hand" }, { x: 300, width: 500 }),
    under: ({ ink }) => [0, 1690].map((y) => box(0, y, 600, 56, 'fill="#fff"') + range(44).map((i) => box((i % 22) * 28, y + (i < 22 ? 0 : 28), 28, 28, `fill="${ink === "#FFFFFF" ? "#1A1917" : ink}" opacity="${(i + (i < 22 ? 0 : 1)) % 2 ? 0 : 1}"`)).join("")).join("") + POP.map((s, i) => box(s.x + 14, s.y + 14, s.width, s.height, `rx="40" fill="${["#FF6B4A", "#3E7BFA", "#FFC533"][i]}"`)).join("") + box(140, 1544, 320, 56, 'rx="28" fill="#FFE27A" stroke="#1A1917" stroke-width="4"'),
    over: () => POP.map((s) => box(s.x, s.y, s.width, s.height, 'rx="40" fill="none" stroke="#1A1917" stroke-width="7"')).join("") + `<g stroke="#1A1917" stroke-width="5" stroke-linejoin="round">` +
      put(526, 128, `<path d="${burst(12, 60, 44)}" fill="#FFE27A"/><path d="M-20 6q20 26 40 0" fill="none" stroke-linecap="round"/><path d="M-14 -14v10M14 -14v10" stroke-linecap="round"/>`, 10) + put(70, 910, `<path d="${heart}" fill="#FF5A6E"/>`, -14, 1.25) + put(530, 1344, `<path d="${burst(5, 58, 27)}" fill="#7ED6B2"/>`, 14) + put(74, 552, `<path d="${spark}" fill="#fff"/>`, 0, 1.5) + "</g>",
  },
  {
    id: "scrap-strip", name: "สมุดภาพ 3 รูป", ...strip, photosRequired: 3, paper: "#D8C3A2", slots: PRINTS,
    words: words({ y: 1562, size: 76, font: "hand", turn: -2 }, { y: 1660, font: "hand" }, { y: 1712, size: 26, font: "hand" }, { x: 300, width: 500 }),
    under: () => PRINTS.map((p) => put(300, p.y + 175, box(-233, -190, 466, 440, 'fill="#000" opacity=".16"') + box(-240, -200, 480, 440, 'fill="#FFFEFB"'), p.turn)).join(""),
    over: ({ ink }) => PRINTS.map((p, i) => put(i % 2 ? 420 : 180, p.y - 22, box(-78, -20, 156, 42, `fill="${["#F29C9C", "#8CC7C1", "#F4CF6B"][i]}" opacity=".82"`) + range(6).map((k) => box(-70 + k * 26, -20, 8, 42, 'fill="#fff" opacity=".35"')).join(""), i % 2 ? 9 : -10)).join("") +
      `<g fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">` + put(546, 470, `<path d="${heart}"/>`, 12, 0.6) + put(48, 958, `<path d="${burst(5, 26, 12)}"/>`, -10) + "</g>",
  },
  {
    id: "polaroid-card", name: "โพลารอยด์ 4×6", ...tall, photosRequired: 1, paper: "#FFFFFF", slots: [{ x: 80, y: 80, width: 1040, height: 1230 }],
    words: words({ y: 1466, size: 124, font: "hand", turn: -2 }, { y: 1602, size: 50, font: "hand" }, { y: 1680, size: 40, font: "hand" }, { x: 600, width: 980 }),
    over: () => put(1040, 1580, `<path d="${heart}" fill="#E4576B"/>`, 14, 1.1) + put(156, 1600, `<path d="${spark}" fill="${GOLD}"/>`, 0, 1.6),
  },
  {
    id: "cover-card", name: "ปกนิตยสาร 4×6", ...tall, photosRequired: 1, paper: "#F2D9CF", slots: [{ x: 0, y: 372, width: 1200, height: 1338 }],
    words: { title: { x: 600, y: 156, width: 1080, size: 184, font: "display", twoLines: true }, date: { x: 60, y: 322, width: 500, size: 36, font: "sans", align: "left" }, thanks: { x: 1140, y: 322, width: 560, size: 36, font: "sans", align: "right" } },
    over: ({ ink }) => box(60, 280, 1080, 3, `fill="${ink}"`) + put(1010, 1520, `<path d="${burst(20, 124, 108)}" fill="#E4432D"/><circle r="88" fill="none" stroke="#fff" stroke-width="3"/><path d="${heart}" fill="#fff" transform="scale(1.15)"/>`, 8),
  },
  {
    id: "floral-card", name: "ซุ้มดอกไม้ 4×6", ...tall, photosRequired: 1, paper: "#1C3328", slots: [DOOR],
    words: words({ y: 1512, size: 132, font: "script", x: 640, width: 940 }, { y: 1642, size: 46 }, { y: 1706, size: 36 }, { x: 600, width: 1000 }),
    over: () => `<path d="${doorway(DOOR, 22)}" fill="none" stroke="${GOLD}" stroke-width="4"/>` + put(1216, -16, bouquet(23), 0, -1.12, 1.12) + put(-16, 1430, bouquet(59, CREAM, BLUSH, ROSE), 0, 0.94, -0.94),
  },
  {
    id: "mosaic-card", name: "รวมภาพ 4 รูป 4×6", ...tall, photosRequired: 4, paper: "#0F1B33",
    slots: [{ x: 50, y: 50, width: 1100, height: 780 }, ...[50, 423, 796].map((x) => ({ x, y: 852, width: 354, height: 500 }))],
    words: words({ y: 1492, size: 126 }, { y: 1626, size: 44, onDark: GOLD }, { y: 1696, size: 36 }, { x: 600, width: 1040 }),
    over: () => [box(90, 1624, 210, 3, ""), box(900, 1624, 210, 3, "")].map((r) => `<g fill="${GOLD}">${r}</g>`).join(""),
  },
  {
    id: "wide-garden", name: "ดอกไม้แนวนอน 6×4", ...wide, photosRequired: 1, paper: "#F6F3EA", slots: [{ x: 0, y: 0, width: 1800, height: 890 }],
    words: words({ y: 1002, size: 96, font: "script", twoLines: false }, { y: 1082, size: 38 }, { y: 1132, size: 30 }, { x: 900, width: 860 }),
    over: () => put(-16, 1216, bouquet(23), 0, 0.98, -0.98) + put(1816, 1216, bouquet(47, CREAM, BLUSH, ROSE), 0, -0.98),
  },
  {
    id: "ticket-wide", name: "ตั๋วงาน 6×4", ...wide, photosRequired: 1, paper: "#F6C445", slots: [{ x: 60, y: 60, width: 1190, height: 1050, round: 28 }],
    words: words({ y: 520, size: 108, font: "display" }, { y: 742, size: 46 }, { y: 814, size: 32 }, { x: 1545, width: 400 }),
    over: ({ ink }) => range(27).map((i) => box(1306, 70 + i * 40, 6, 20, `rx="3" fill="${ink}" opacity=".55"`)).join("") + [0, 1200].map((y) => `<circle cx="1309" cy="${y}" r="46" fill="#fff"/>`).join("") + put(1545, 230, `<path d="${burst(16, 112, 90)}" fill="${ink}"/><path d="${burst(5, 62, 27)}" fill="#fff" opacity=".95"/>`) + box(1375, 652, 340, 4, `fill="${ink}"`) + `<g fill="${ink}">${range(26).map((i) => box(1375 + i * 13.2, 930, [4, 8, 3, 10, 6][i % 5], 150, "")).join("")}</g>`,
  },
  {
    id: "trio-wide", name: "สามช่อง 6×4", ...wide, photosRequired: 3, paper: "#DCE6EC",
    slots: [{ x: 60, y: 60, width: 546, height: 870 }, { x: 627, y: 60, width: 546, height: 870, arch: true }, { x: 1194, y: 60, width: 546, height: 870 }],
    words: { title: { x: 60, y: 1040, width: 1000, size: 112, font: "serif", align: "left" }, date: { x: 1740, y: 1012, width: 600, size: 44, font: "sans", align: "right" }, thanks: { x: 1740, y: 1074, width: 600, size: 32, font: "sans", align: "right" } },
  },
  {
    id: "brand-strip-3", name: "แบรนด์ 3 รูป", ...strip, photosRequired: 3, paper: "", slots: down([36, 452, 868], { x: 36, width: 528, height: 396 }),
    logo: { x: 80, y: 1306, width: 440, height: 220 },
    words: words({ y: 1450, size: 78, font: "sans" }, { y: 1584 }, { y: 1640 }, { x: 300, width: 520 }),
    besideLogo: words({ y: 1590, size: 46, font: "sans", twoLines: false }, { y: 1654, size: 28 }, { y: 1702, size: 24 }, { x: 300, width: 520 }),
  },
  {
    id: "brand-wide", name: "แบรนด์แนวนอน 6×4", ...wide, photosRequired: 1, paper: "", slots: [{ x: 0, y: 0, width: 1800, height: 930 }],
    logo: { x: 60, y: 972, width: 520, height: 170 },
    words: { title: { x: 60, y: 1040, width: 1060, size: 92, font: "sans", align: "left" }, date: { x: 1740, y: 1016, width: 560, size: 42, font: "sans", align: "right" }, thanks: { x: 1740, y: 1078, width: 560, size: 32, font: "sans", align: "right" } },
    besideLogo: { title: { x: 1740, y: 1004, width: 1080, size: 62, font: "sans", align: "right" }, date: { x: 1740, y: 1072, width: 1080, size: 36, font: "sans", align: "right" }, thanks: { x: 1740, y: 1122, width: 1080, size: 28, font: "sans", align: "right" } },
  },
];

/** Events made before the cards were redrawn keep the nearest new one. */
const RENAMED: Record<string, string> = {
  "wedding-classic": "arch-strip",
  "minimal-editorial-4": "film-strip",
  "postcard-signature": "polaroid-card",
  "postcard-landscape": "wide-garden",
  "garden-postcard": "floral-card",
  "blossom-postcard": "floral-card",
  "couple-postcard": "floral-card",
  "garden-landscape": "wide-garden",
  "blossom-strip": "garden-strip",
  "sticker-strip": "pop-strip",
};

export function getCloudTemplate(id: string): CloudTemplate {
  return CLOUD_TEMPLATES.find((t) => t.id === (RENAMED[id] || id)) || CLOUD_TEMPLATES[1];
}

/** The card's colours: the one chosen, or the event's own on brand cards, or the design's. */
export function coloursOf(t: CloudTemplate, chosen?: string, accent?: string): Colours {
  const paper = chosen || (t.logo && (accent || "#0C4369")) || t.paper;
  return { paper, ink: inkOn(paper) };
}
