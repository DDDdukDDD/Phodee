import { resizeImageForCloud } from "../lib/canvasComposer";
import { type Developed, develop } from "../lib/darkroom";
import type { Edit } from "../lib/develop";
import { api, ApiError, type StudioEvent } from "./api";
import { sourceCode, takenTime } from "./taken";

export type Ready = Awaited<ReturnType<typeof resizeImageForCloud>> & { takenAt?: string; source?: File; look?: Edit; done?: Developed };

/** What this event develops new photos of a duty with, if anything. */
export const lookFor = (event: StudioEvent | null | undefined, duty: string): Edit | undefined => event?.looks?.[duty as "backdrop" | "roam"];

/** Fails when the file is not a picture this browser can open. */
export const preparePhoto = async (file: File, look?: Edit): Promise<Ready> => {
  let done: Developed | undefined;
  const base = await resizeImageForCloud(file, 2400, 0.88, look && (async (full) => void (done = await develop({ source: full, width: full.width, height: full.height }, look))));
  return { ...base, takenAt: await takenTime(file), source: file, ...(done && { look, done }) };
};

// Guests wait for developed photos, nobody waits for originals: an original goes only while no photo is on its way,
// and one at a time.
let front = 0;
export const sendingNow = () => front > 0;
/** Told of every photo that reached the guests' side, with the copy that was sent: reading faces starts only then. */
export const photoIn = new Set<(eventId: string, photoId: string, file: Blob) => void>();
let behind = false;
const turns: (() => void)[] = [];
const nextTurn = () => {
  if (front || behind || !turns.length) return;
  behind = true;
  turns.shift()!();
};

/** `onIn` is called as soon as the photo can be seen; the promise ends when the original is in too. */
export async function uploadPhoto(eventId: string, r: Ready, folder: string, duty = "", onIn?: () => void): Promise<void> {
  const fd = new FormData();
  fd.append("file", r.done?.file ?? r.fullBlob, r.filename);
  fd.append("thumb", r.done?.thumb ?? r.thumbBlob, "thumb.jpg");
  if (r.look) fd.append("edit", JSON.stringify(r.look));
  fd.append("filename", r.filename);
  fd.append("folder", folder);
  fd.append("width", String(r.width));
  fd.append("height", String(r.height));
  if (duty) fd.append("duty", duty);
  if (r.takenAt) fd.append("takenAt", r.takenAt);
  if (r.source) fd.append("sourceId", await sourceCode(eventId, r.source));
  // Both times are this device's own, so a clock set wrong does not matter.
  if (r.source) fd.append("age", String(Date.now() - r.source.lastModified));
  front++;
  const { photo } = await api<{ photo: { id: string } }>(`/events/${eventId}/photos`, "POST", fd).finally(() => (front--, nextTurn()));
  onIn?.();
  photoIn.forEach((f) => f(eventId, photo.id, r.done?.file ?? r.fullBlob));
  if (!r.done) return;
  // The original counts as part of the sending: if it fails, the photo is sent again, and the server knows it has the first half.
  await new Promise<void>((go) => (turns.push(go), nextTurn()));
  const raw = new FormData();
  raw.append("file", r.fullBlob, r.filename);
  await api(`/photos/${photo.id}/original`, "POST", raw).finally(() => ((behind = false), nextTurn()));
}

/** The picture is fine; the line or the server is not. Worth trying again by itself. */
export const worthRetry = (err: unknown) => err instanceof ApiError && (err.status === 0 || err.status === 429 || err.status >= 500);
