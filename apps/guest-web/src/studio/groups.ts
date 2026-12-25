/** Photos taken one after another belong to the same guests. A pause this long starts the next group. */
const PAUSE = 60_000;

export interface Group<T> {
  id: string;
  /** When its newest photo came in. */
  at: number;
  items: T[];
  /** Every photo in it is on a card already. */
  done: boolean;
}

/** Splits a list sorted by time, newest or oldest first, wherever the team paused. */
export function groupPhotos<T extends { id: string; createdAt?: string; made?: boolean }>(photos: T[]): Group<T>[] {
  const groups: Group<T>[] = [];
  let before = NaN;
  for (const p of photos) {
    const at = Date.parse(p.createdAt || "") || 0;
    const last = groups[groups.length - 1];
    if (last && Math.abs(before - at) <= PAUSE) {
      last.items.push(p);
      last.at = Math.max(last.at, at);
      last.done &&= Boolean(p.made);
    } else groups.push({ id: p.id, at, items: [p], done: Boolean(p.made) });
    before = at;
  }
  return groups;
}
