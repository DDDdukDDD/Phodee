/** A face as 128 numbers. Nobody can turn them back into a picture, but they do point at one person: handle with care. */
export const SIZE = 128;
/** At least this alike: most likely the same person. */
export const SURE = 0.42;
/** Less than sure, still worth showing under "may be". */
export const MAYBE = 0.36;
/** Alike enough to help find the harder photos of the same person. */
export const STRONG = 0.48;
/** What the second look asks for, made from the clear finds together. */
export const GROWN = 0.46;
/** The numbers are deleted this many days after the event, or after its last photo if that is later. */
export const KEEP_DAYS = 7;
/** A selfie is compared with this many photos at a time. */
export const PAGE = 800;

export const unit = (v: ArrayLike<number>): number[] => {
  const a = Array.from(v);
  const l = Math.hypot(...a) || 1;
  return a.map((x) => x / l);
};
/** One byte per number, as text: small enough to keep thousands. */
export const packFace = (v: ArrayLike<number>) => btoa(String.fromCharCode(...unit(v).map((x) => Math.max(-127, Math.min(127, Math.round(x * 320))) + 128)));
export function readFace(s: unknown): number[] | null {
  if (typeof s !== "string" || !/^[A-Za-z0-9+/]{171}=$/.test(s)) return null;
  const b = atob(s);
  const v = new Array<number>(SIZE);
  let d = 0;
  for (let i = 0; i < SIZE; i++) d += (v[i] = b.charCodeAt(i) - 128) ** 2;
  if (!d) return null;
  d = Math.sqrt(d);
  for (let i = 0; i < SIZE; i++) v[i] /= d;
  return v;
}
export const like = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < SIZE; i++) s += a[i] * b[i];
  return s;
};

export interface Hit {
  uuid: string;
  score: number;
}
/** Two looks through the event: the selfie itself, then the middle of its clear finds. A photo is in one group only. */
export function sortHits(first: Hit[], second: Hit[]) {
  const sure = first.filter((h) => h.score >= SURE).sort((a, b) => b.score - a.score);
  const had = new Set(sure.map((h) => h.uuid));
  const rest = new Map<string, number>();
  for (const h of [...first.filter((x) => x.score >= MAYBE), ...second.filter((x) => x.score >= GROWN)]) if (!had.has(h.uuid)) rest.set(h.uuid, Math.max(h.score, rest.get(h.uuid) || 0));
  return { sure: sure.map((h) => h.uuid), maybe: [...rest].sort((a, b) => b[1] - a[1]).map(([u]) => u) };
}
