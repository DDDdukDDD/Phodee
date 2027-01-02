// The studio's own look files, and developing photos that are already in the system.
// The original is kept under its own key for as long as the photo lives; what everyone sees is the developed copy.
import { hasLut, LUT_LOCKED } from "../src/lib/prices";
import { cleanEdit, isPlain, LUT_BYTES, LUT_ID, type Edit } from "../src/lib/develop";
import type { AccountContext } from "./accounts";
import type { Member } from "./work";

export const LOOK_TABLES = [
  `CREATE TABLE IF NOT EXISTS studio_luts (
    id TEXT PRIMARY KEY,
    studio_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_studio_luts_studio ON studio_luts (studio_id)`,
];
export const LOOK_COLUMNS: Array<[string, string, string]> = [
  // What new photos of each duty are developed with.
  ["events", "looks", "TEXT NOT NULL DEFAULT ''"],
  // Empty while the photo is as it was taken. edit_json alone means the original is still on its way.
  ["source_photos", "raw_key", "TEXT NOT NULL DEFAULT ''"],
  ["source_photos", "edit_json", "TEXT NOT NULL DEFAULT ''"],
];
const MAX_LUTS = 30;

const parse = (v: unknown) => {
  try {
    return JSON.parse(String(v || "null"));
  } catch {
    return null;
  }
};
/** Null when there is nothing to keep. */
export const readEdit = (v: unknown): Edit | null => {
  const raw = parse(v);
  if (!raw) return null;
  const e = cleanEdit(raw);
  return isPlain(e) ? null : e;
};
export function cleanLooks(raw: unknown): Record<string, Edit> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, Edit> = {};
  for (const duty of ["backdrop", "roam"]) {
    const e = r[duty] ? cleanEdit(r[duty]) : null;
    if (e && !isPlain(e)) out[duty] = e;
  }
  return out;
}
export const readLooks = (v: unknown) => cleanLooks(parse(v));

/** A LUT the plan does not include. One the event already uses goes on working, so nothing changes in the middle of an event. */
export const lutShut = (plan: unknown, e: Edit | null | undefined, ...had: unknown[]) => Boolean(!hasLut(plan) && e?.lut && !had.some((x) => String(x || "").includes(e.lut)));

/** A new name each time: browsers keep a photo they have seen for a week. */
export const editedKey = (eventId: string, photoId: string, small = false, tag = hex(4)) => `private/events/${eventId}/${photoId}_e${tag}${small ? "_t" : ""}.jpg`;
/** Changes the public address when a photo was developed again, so guests' phones fetch the new one. */
export const editTag = (key: unknown) => String(key || "").match(/_e([a-f0-9]{8})\.jpg$/)?.[1] || "";
const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

interface LookContext extends AccountContext {
  session: { role: string; studioId: string; member: Member | null };
  put: (key: string, bytes: ArrayBuffer) => Promise<void>;
  get: (key: string) => Promise<ArrayBuffer | null>;
  remove: (keys: string[]) => Promise<void>;
  isJpeg: (bytes: Uint8Array) => boolean;
  maxBytes: number;
  /** Brings the guests' copy up to date, when they have one. */
  again: (photoId: string) => Promise<void>;
}

export async function lookRoutes(c: LookContext): Promise<Response | null> {
  const { db, json, method, path, session } = c;
  const { member } = session;
  const lutKey = (id: string) => `private/studios/${session.studioId}/luts/${id}.bin`;

  if (path === "/luts" && method === "GET") {
    const { results } = await db.prepare(`SELECT id, name FROM studio_luts WHERE studio_id = ? ORDER BY created_at`).bind(session.studioId).all<{ id: string; name: string }>();
    return json({ luts: results || [] });
  }
  if (path === "/luts" && method === "POST") {
    if (session.role !== "owner") return json({ error: "เฉพาะเจ้าของที่เพิ่ม LUT ได้" }, 403);
    const form = await c.request.formData();
    const file = form.get("table");
    const name = String(form.get("name") || "").trim().slice(0, 40) || "LUT";
    if (!(file instanceof File) || file.size !== LUT_BYTES) return json({ error: "ไฟล์นี้อ่านไม่ได้ ใช้ไฟล์ LUT นามสกุล .cube" }, 400);
    const n = await db.prepare(`SELECT COUNT(*) AS n FROM studio_luts WHERE studio_id = ?`).bind(session.studioId).first<{ n: number }>();
    if (Number(n?.n || 0) >= MAX_LUTS) return json({ error: `เก็บได้ ${MAX_LUTS} ไฟล์ ลบอันที่ไม่ใช้ก่อน` }, 409);
    const id = `lut-${hex(6)}`;
    await c.put(lutKey(id), await file.arrayBuffer());
    await db.prepare(`INSERT INTO studio_luts (id, studio_id, name, created_at) VALUES (?, ?, ?, ?)`).bind(id, session.studioId, name, new Date().toISOString()).run();
    return json({ lut: { id, name } }, 201);
  }
  const one = path.match(/^\/luts\/([\w-]+)$/);
  if (one && LUT_ID.test(one[1])) {
    const row = await db.prepare(`SELECT id FROM studio_luts WHERE id = ? AND studio_id = ?`).bind(one[1], session.studioId).first();
    if (!row) return json({ error: "ไม่พบ LUT นี้" }, 404);
    if (method === "GET") {
      const bytes = await c.get(lutKey(one[1]));
      if (!bytes) return json({ error: "ไม่พบ LUT นี้" }, 404);
      return new Response(bytes, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff" } });
    }
    if (method === "DELETE") {
      if (session.role !== "owner") return json({ error: "เฉพาะเจ้าของที่ลบ LUT ได้" }, 403);
      // An event that still uses it would send its next photos without the look, and nobody would know.
      const used = await db.prepare(`SELECT name FROM events WHERE studio_id = ? AND archived_at IS NULL AND (instr(looks, ?) > 0 OR instr(card_style, ?) > 0) LIMIT 1`).bind(session.studioId, one[1], one[1]).first<{ name: string }>();
      if (used) return json({ error: `งาน “${used.name}” ยังใช้ LUT นี้อยู่ เปลี่ยนโทนของงานหรือของการ์ดในงานนั้นก่อน` }, 409);
      await db.prepare(`DELETE FROM studio_luts WHERE id = ?`).bind(one[1]).run();
      await c.remove([lutKey(one[1])]);
      return json({ ok: true });
    }
  }

  const m = path.match(/^\/photos\/([\w-]+)\/(edit|original)$/);
  if (!m || method !== "POST") return null;
  const photo = await db
    .prepare(
      `SELECT p.id, p.event_id, e.plan, e.looks, e.card_style, p.duty, p.r2_key, p.thumb_key, p.raw_key, p.edit_json, p.size_bytes FROM source_photos p
       JOIN events e ON e.id = p.event_id WHERE p.id = ? AND e.studio_id = ? AND e.archived_at IS NULL`,
    )
    .bind(m[1], session.studioId)
    .first<{ id: string; event_id: string; plan: string; looks: string; card_style: string; duty: string; r2_key: string; thumb_key: string; raw_key: string; edit_json: string; size_bytes: number }>();
  if (!photo || (member && (member.eventId !== photo.event_id || member.duty !== photo.duty))) return json({ error: "ไม่พบรูป" }, 404);
  const form = await c.request.formData();
  const read = async (name: string, most: number) => {
    const f = form.get(name);
    if (!(f instanceof File) || f.size > most) return null;
    const bytes = await f.arrayBuffer();
    return c.isJpeg(new Uint8Array(bytes)) ? bytes : null;
  };

  if (m[2] === "original") {
    // Sent after the developed copy, so guests never wait for it. Safe to send twice.
    if (!photo.edit_json || photo.raw_key) return json({ ok: true });
    const file = await read("file", c.maxBytes);
    if (!file) return json({ error: "รองรับเฉพาะไฟล์ JPG เท่านั้น" }, 400);
    const key = `private/events/${photo.event_id}/${photo.id}.jpg`;
    await c.put(key, file);
    await db.prepare(`UPDATE source_photos SET raw_key = ?, size_bytes = size_bytes + ? WHERE id = ? AND raw_key = ''`).bind(key, file.byteLength, photo.id).run();
    return json({ ok: true });
  }

  const edit = readEdit(form.get("edit"));
  if (lutShut(photo.plan, edit, photo.edit_json, photo.looks, photo.card_style)) return json({ error: LUT_LOCKED, code: "PLAN" }, 402);
  if (photo.edit_json && !photo.raw_key) return json({ error: "ไฟล์ต้นฉบับของรูปนี้ยังส่งไม่ถึง รอสักครู่แล้วลองใหม่", code: "RAW_LATE" }, 409);
  const raw = photo.raw_key || photo.r2_key;
  const thumb = await read("thumb", 2 * 1024 * 1024);
  const file = edit ? await read("file", c.maxBytes) : null;
  if (!thumb || (edit && !file)) return json({ error: "ไฟล์รูปไม่ครบ ลองใหม่อีกครั้ง" }, 400);
  const tag = hex(4);
  const key = edit ? editedKey(photo.event_id, photo.id, false, tag) : raw;
  const small = editedKey(photo.event_id, photo.id, true, tag);
  await c.put(small, thumb);
  if (file) await c.put(key, file);
  // The original's own size stays counted; only the developed copy's part changes.
  const was = photo.raw_key ? Number(form.get("rawBytes") || 0) : photo.size_bytes;
  const done = await db
    .prepare(`UPDATE source_photos SET r2_key = ?, thumb_key = ?, raw_key = ?, edit_json = ?, width = ?, height = ?, size_bytes = ? WHERE id = ? AND r2_key = ?`)
    .bind(key, small, edit ? raw : "", edit ? JSON.stringify(edit) : "", Math.max(0, Number(form.get("width")) || 0), Math.max(0, Number(form.get("height")) || 0), Math.max(0, Math.round(was)) + (file?.byteLength || 0), photo.id, photo.r2_key)
    .run();
  if (!done.meta?.changes) {
    // Somebody else saved this photo a moment ago: theirs stands.
    await c.remove(edit ? [key, small] : [small]);
    return json({ error: "มีคนแต่งรูปนี้ไปก่อนแล้ว เปิดรูปใหม่อีกครั้ง", code: "CHANGED" }, 409);
  }
  const old = [photo.thumb_key, ...(photo.raw_key ? [photo.r2_key] : [])].filter((k) => k && !k.startsWith("static:") && k !== raw && k !== key);
  if (old.length) await c.remove(old);
  await c.again(photo.id);
  return json({ ok: true, url: `/api/media/${key}`, thumbUrl: `/api/media/${small}` });
}
