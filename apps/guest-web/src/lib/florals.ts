/** Leaves, roses and small blossoms for the card designs, as SVG. Drawn here, so there is nothing to license. */
type Tones = readonly string[];
const n = (v: number) => +v.toFixed(1);
const rad = (d: number) => (d * Math.PI) / 180;
const at = (x: number, y: number, turn: number, body: string) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)})">${body}</g>`;

const SAGE: Tones[] = [["#8FA68A", "#7B9477"], ["#A5B79C", "#91A689"], ["#748F72", "#627D61"], ["#B9C6AC", "#A6B599"]];
const OLIVE: Tones[] = [["#9DA77F", "#89946B"], ["#B4BB95", "#A0A881"], ["#7F8D67", "#6D7B56"]];
export const BLUSH: Tones = ["#F6D9D5", "#F0C6C2", "#E8B0AE", "#DD9A9B", "#CC8386"];
export const CREAM: Tones = ["#FDF4E8", "#F9E9D6", "#F2DAC0", "#E8C7A6", "#D9B08B"];
export const ROSE: Tones = ["#EDB9B7", "#E3A2A2", "#D58A8D", "#C37478", "#AB5F65"];

/** A corner arrangement growing from (0,0) to the right and down, about 520 wide. The same seed always draws the same flowers. */
export function bouquet(seed: number, a = BLUSH, b = CREAM, c = ROSE): string {
  const rnd = (from: number, to: number) => {
    seed = (seed * 16807) % 2147483647;
    return from + ((seed - 1) / 2147483646) * (to - from);
  };
  const pick = (list: Tones[]) => list[Math.floor(rnd(0, list.length))];
  const leaf = (len: number, wide: number, [x, y]: Tones) =>
    `<path d="M0 0C${n(len * 0.25)} ${n(-wide)} ${n(len * 0.7)} ${n(-wide * 0.8)} ${n(len)} 0Z" fill="${x}"/><path d="M0 0C${n(len * 0.25)} ${n(wide)} ${n(len * 0.7)} ${n(wide * 0.8)} ${n(len)} 0Z" fill="${y}"/>`;
  const round = (s: number, [x]: Tones) => `<ellipse cx="${n(s * 0.55)}" rx="${n(s * 0.55)}" ry="${n(s * 0.5)}" fill="${x}"/>`;
  const branch = (x: number, y: number, angle: number, length: number, bend: number, size: number, full = false) => {
    const step = size * 0.42;
    const count = Math.floor(length / step);
    let [px, py, turn] = [x, y, angle];
    let line = `M${n(x)} ${n(y)}`;
    let leaves = "";
    for (let i = 0; i < count; i++) {
      turn += bend / count;
      px += Math.cos(rad(turn)) * step;
      py += Math.sin(rad(turn)) * step;
      line += `L${n(px)} ${n(py)}`;
      if (!i) continue;
      const s = size * (1 - (i / count) * 0.55) * rnd(0.85, 1.12);
      leaves += at(px, py, turn + (i % 2 ? 1 : -1) * rnd(38, 58), full ? round(s * 0.82, pick(OLIVE)) : leaf(s, s * 0.21, pick(SAGE)));
    }
    return `<path d="${line}" fill="none" stroke="#7E8F72" stroke-width="3.2" stroke-linecap="round"/>${leaves}${at(px, py, turn, leaf(size * 0.5, size * 0.1, pick(SAGE)))}`;
  };
  const breath = (x: number, y: number, angle: number, length: number) => {
    let out = "";
    for (let i = 0; i < 10; i++) {
      const t = rad(angle + rnd(-32, 32));
      const l = length * rnd(0.45, 1);
      const [ex, ey] = [x + Math.cos(t) * l, y + Math.sin(t) * l];
      const r = rnd(5, 9);
      out += `<path d="M${x} ${y}L${n(ex)} ${n(ey)}" stroke="#A9B39A" stroke-width="1.8"/>`;
      for (let k = 0; k < 5; k++) out += `<circle cx="${n(ex + Math.cos(rad(k * 72)) * r * 0.8)}" cy="${n(ey + Math.sin(rad(k * 72)) * r * 0.8)}" r="${n(r * 0.62)}" fill="#fff"/>`;
      out += `<circle cx="${n(ex)}" cy="${n(ey)}" r="${n(r * 0.35)}" fill="#E8C98A"/>`;
    }
    return out;
  };
  const petal = (r: number, w: number) =>
    `M0 0C${n(-w)} ${n(-r * 0.35)} ${n(-w * 0.95)} ${n(-r)} ${n(-w * 0.18)} ${n(-r)}Q0 ${n(-r * 0.93)} ${n(w * 0.18)} ${n(-r)}C${n(w * 0.95)} ${n(-r)} ${n(w)} ${n(-r * 0.35)} 0 0Z`;
  const rose = (r: number, t: Tones) =>
    [[1, 7, 0.62], [0.8, 6, 0.58], [0.61, 6, 0.46], [0.43, 5, 0.36], [0.27, 4, 0.24]]
      .map(([size, count, wide], i) => {
        const turn = rnd(0, 360);
        let out = "";
        for (let k = 0; k < count; k++)
          out += `<path transform="rotate(${n(turn + (k * 360) / count + rnd(-6, 6))})" d="${petal(r * size * rnd(0.94, 1.06), r * wide)}" fill="${t[i]}" stroke="${t[Math.min(4, i + 1)]}" stroke-width="1.6" stroke-opacity=".55"/>`;
        return out;
      })
      .join("");
  const daisy = (r: number, t: Tones) => {
    let out = "";
    for (let k = 0; k < 5; k++) out += `<path transform="rotate(${n(k * 72 + rnd(-5, 5))})" d="${petal(r, r * 0.62)}" fill="${t[k % 2]}" stroke="${t[2]}" stroke-width="1.4"/>`;
    for (let k = 0; k < 11; k++) out += `<circle cx="${n(Math.cos(rad(k * 33)) * r * 0.34)}" cy="${n(Math.sin(rad(k * 33)) * r * 0.34)}" r="${n(r * 0.05)}" fill="#B98B3E"/>`;
    return `${out}<circle r="${n(r * 0.15)}" fill="#DDBB74"/>`;
  };
  return (
    branch(20, 30, 2, 470, 18, 78) +
    branch(30, 20, 88, 430, -18, 78) +
    branch(40, 40, 24, 330, 22, 60, true) +
    branch(40, 40, 64, 300, -20, 60, true) +
    breath(120, 60, 18, 230) +
    breath(60, 120, 74, 210) +
    at(196, 40, 0, daisy(58, b)) +
    at(46, 190, 0, rose(62, b)) +
    at(150, 122, 0, daisy(44, a)) +
    at(72, 72, 0, rose(104, a)) +
    at(176, 86, 0, rose(50, c))
  );
}
