import { resizeImageForCloud } from "../lib/canvasComposer";
import { api, ApiError } from "./api";
import { sourceCode, takenTime } from "./taken";

export type Ready = Awaited<ReturnType<typeof resizeImageForCloud>> & { takenAt?: string; source?: File };

/** Fails when the file is not a picture this browser can open. */
export const preparePhoto = async (file: File): Promise<Ready> => ({
  ...(await resizeImageForCloud(file, 2400, 0.88)),
  takenAt: await takenTime(file),
  source: file,
});

export async function uploadPhoto(eventId: string, r: Ready, folder: string, duty = ""): Promise<void> {
  const fd = new FormData();
  fd.append("file", r.fullBlob, r.filename);
  fd.append("thumb", r.thumbBlob, "thumb.jpg");
  fd.append("filename", r.filename);
  fd.append("folder", folder);
  fd.append("width", String(r.width));
  fd.append("height", String(r.height));
  if (duty) fd.append("duty", duty);
  if (r.takenAt) fd.append("takenAt", r.takenAt);
  if (r.source) fd.append("sourceId", await sourceCode(eventId, r.source));
  await api(`/events/${eventId}/photos`, "POST", fd);
}

/** The picture is fine; the line or the server is not. Worth trying again by itself. */
export const worthRetry = (err: unknown) => err instanceof ApiError && (err.status === 0 || err.status === 429 || err.status >= 500);
