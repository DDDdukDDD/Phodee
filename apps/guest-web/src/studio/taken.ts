/** When the camera took this picture, read from the file itself. The file's own date is used when it does not say. */
export async function takenTime(file: File): Promise<string> {
  const fallback = new Date(file.lastModified || Date.now()).toISOString();
  try {
    const head = new TextDecoder("latin1").decode(await file.slice(0, 128 * 1024).arrayBuffer());
    return readTaken(head) || fallback;
  } catch {
    return fallback;
  }
}

/** Cameras write "2027:01:09 18:04:55" a few times: taken, and later edited. The earliest is when it was taken. */
export function readTaken(head: string): string {
  const times = [...head.matchAll(/(20\d\d):([01]\d):([0-3]\d) ([0-2]\d):([0-5]\d):([0-5]\d)/g)]
    .map(([, y, m, d, h, i, s]) => new Date(+y, +m - 1, +d, +h, +i, +s).getTime())
    .filter(Number.isFinite);
  return times.length ? new Date(Math.min(...times)).toISOString() : "";
}

/** The same picture always gets the same code, so sending it again after a lost answer or a closed page never makes two. */
export async function sourceCode(eventId: string, file: File): Promise<string> {
  const d = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${eventId}|${file.name}|${file.size}|${file.lastModified}`));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 20);
}
