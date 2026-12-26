/** Colours offered for a card's background. Any other colour can be chosen in the Studio. */
export const PAPERS = [
  ["#0F1B33", "น้ำเงินเข้ม"],
  ["#5B1220", "แดงเข้ม"],
  ["#1C2E24", "เขียวเข้ม"],
  ["#141414", "ดำ"],
  ["#F6DAD8", "ชมพูอ่อน"],
  ["#D6E4F0", "ฟ้าอ่อน"],
  ["#FFFFFF", "ขาว"],
] as const;

export const isColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** Dark words on a light colour, white words on a dark one. */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#1A1917";
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.4 ? "#1A1917" : "#FFFFFF";
}
