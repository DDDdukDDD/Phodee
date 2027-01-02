// Finding one's own photos by face. Off until the studio switches it on for an event.
// The pictures are read in the browser; only numbers come here, and they go again with the photo, the event or its last day.
import { KEEP_DAYS, like, MAYBE, packFace, PAGE, readFace, SIZE, STRONG, SURE } from "../src/lib/faces";
import { expiryFor } from "../src/lib/event-date";
import { FACES_LOCKED, hasFaces } from "../src/lib/prices";
import { type AccountContext, tryCount } from "./accounts";
import type { Member } from "./work";

type Db = AccountContext["db"];

export const FACE_TABLES = [
  // item_id is a photo (ph-…) or a card (str-…). No faces in it is kept too, as an empty list, so it is not read again.
  `CREATE TABLE IF NOT EXISTS photo_faces (
    item_id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    faces TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_photo_faces_event ON photo_faces (event_id, item_id)`,
  // Guests who asked not to be found in this event.
  `CREATE TABLE IF NOT EXISTS face_outs (
    event_id TEXT NOT NULL,
    face TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_face_outs_event ON face_outs (event_id)`,
];
export const FACE_COLUMNS: Array<[string, string, string]> = [
  // 0 = off, 1 = on, 2 = its days are over and the numbers are deleted.
  ["events", "faces", "INTEGER NOT NULL DEFAULT 0"],
  ["events", "faces_until", "TEXT NOT NULL DEFAULT ''"],
];
const OUTS = 200;
const FACES_PER_PHOTO = 60;

export async function forgetFaces(db: Db, eventId: string): Promise<void> {
  await db.prepare(`DELETE FROM photo_faces WHERE event_id = ?`).bind(eventId).run();
  await db.prepare(`DELETE FROM face_outs WHERE event_id = ?`).bind(eventId).run();
}
export const forgetItem = (db: Db, itemId: string) => db.prepare(`DELETE FROM photo_faces WHERE item_id = ?`).bind(itemId).run();

/** Events whose days are over lose their numbers. Returns them, so their albums can stop offering the search. */
export async function endDueFaces(db: Db): Promise<string[]> {
  const due = (await db.prepare(`SELECT id FROM events WHERE faces = 1 AND faces_until < ? LIMIT 3`).bind(new Date().toISOString()).all<{ id: string }>()).results || [];
  for (const { id } of due) {
    await db.prepare(`UPDATE events SET faces = 2 WHERE id = ?`).bind(id).run();
    await forgetFaces(db, id);
  }
  return due.map((x) => x.id);
}

const listOf = (raw: string): number[][] => raw.split(" ").map(readFace).filter((v): v is number[] => v !== null);

/** The owner's switch, and the Studio's own reading of photos. `changed` rewrites the guests' album. */
export async function faceRoutes(c: AccountContext, s: { studioId: string; role: string; member: Member | null }, base: string, changed: (eventId: string) => Promise<void>): Promise<Response | null> {
  const { db, json, method, path } = c;
  const id = path.match(/^\/events\/([\w-]+)\/faces$/)?.[1];
  if (!id) return null;
  const evt = await db.prepare(`SELECT plan, date_text, faces, faces_until FROM events WHERE id = ? AND studio_id = ? AND archived_at IS NULL`).bind(id, s.studioId).first<{ plan: string; date_text: string; faces: number; faces_until: string }>();
  if (!evt) return json({ error: "ไม่พบงานนี้" }, 404);

  if (method === "PUT") {
    if (s.role !== "owner" || s.member) return json({ error: "เฉพาะเจ้าของงาน" }, 403);
    const body = ((await c.request.json().catch(() => null)) || {}) as { on?: unknown; told?: unknown };
    if (body.on === true) {
      if (!hasFaces(evt.plan)) return json({ error: FACES_LOCKED, code: "PLAN" }, 402);
      if (body.told !== true) return json({ error: "ยืนยันก่อนว่าจะแจ้งแขกในงาน" }, 400);
      await db.prepare(`UPDATE events SET faces = 1, faces_until = ? WHERE id = ?`).bind(expiryFor(evt.date_text, KEEP_DAYS), id).run();
    } else {
      // Switched off first, so a photo being read right now cannot be added after the clearing.
      await db.prepare(`UPDATE events SET faces = 0, faces_until = '' WHERE id = ?`).bind(id).run();
      await forgetFaces(db, id);
    }
    await changed(id);
    return json({ ok: true, faces: body.on === true ? 1 : 0 });
  }
  if (evt.faces !== 1) return method === "GET" ? json({ todo: [], done: 0, total: 0 }) : json({ error: "งานนี้ไม่ได้เปิดค้นหาด้วยใบหน้า" }, 409);

  // A team photographer's device reads only their own part's photos.
  const duty = s.member?.duty || "";
  const cards = !duty || duty === "booth";
  const photosOf = `SELECT p.id, p.r2_key AS k, '' AS u, p.created_at AS at FROM source_photos p WHERE p.event_id = ? AND p.duty <> 'device'${duty && " AND p.duty = ?"}`;
  const items = cards
    ? `${photosOf} UNION ALL SELECT s.id, '' AS k, s.uuid AS u, s.created_at AS at FROM strips s WHERE s.event_id = ? AND s.deleted_at IS NULL AND s.id NOT LIKE 'str-ph-%' AND s.id NOT LIKE 'str-try-%' AND s.id NOT LIKE 'str-demo-%'`
    : photosOf;
  const whose = [id, ...(duty ? [duty] : []), ...(cards ? [id] : [])];

  if (method === "GET") {
    const wait = Math.min(600, Math.max(0, Number(new URL(c.request.url).searchParams.get("older")) || 0));
    const before = new Date(Date.now() - wait * 1000).toISOString();
    const todo = await db
      .prepare(`SELECT i.id, i.k, i.u FROM (${items}) i LEFT JOIN photo_faces f ON f.item_id = i.id WHERE f.item_id IS NULL AND i.at <= ? ORDER BY i.at DESC LIMIT 24`)
      .bind(...whose, before)
      .all<{ id: string; k: string; u: string }>();
    const n = await db.prepare(`SELECT COUNT(*) AS total, COUNT(f.item_id) AS done FROM (${items}) i LEFT JOIN photo_faces f ON f.item_id = i.id`).bind(...whose).first<{ total: number; done: number }>();
    return json({ todo: (todo.results || []).filter((x) => x.u || !x.k.startsWith("static:")).map((x) => ({ id: x.id, url: x.u ? `${base}/strips/${x.u}.jpg` : `/api/media/${x.k}` })), done: Number(n?.done || 0), total: Number(n?.total || 0) });
  }
  if (method !== "POST") return null;

  const body = ((await c.request.json().catch(() => null)) || {}) as { items?: unknown };
  const list = (Array.isArray(body.items) ? body.items : []).slice(0, 24).filter((x): x is { id: string; faces: unknown[] } => typeof x?.id === "string" && /^(ph|str)-[\w-]{1,60}$/.test(x.id) && Array.isArray(x.faces));
  if (!list.length) return json({ error: "ไม่มีข้อมูล" }, 400);
  const outs = ((await db.prepare(`SELECT face FROM face_outs WHERE event_id = ?`).bind(id).all<{ face: string }>()).results || []).map((x) => readFace(x.face)!).filter(Boolean);
  let fresh = false;
  for (const x of list) {
    const has = await db.prepare(`SELECT at FROM (${items}) WHERE id = ?`).bind(...whose, x.id).first<{ at: string }>();
    if (!has) continue;
    if (Date.now() - Date.parse(has.at) < 86400_000) fresh = true;
    const faces = x.faces.slice(0, FACES_PER_PHOTO).map(readFace).filter((v): v is number[] => v !== null && !outs.some((o) => like(o, v) >= SURE));
    // Only while the search is still on and the photo still there: either may have gone while this was being read.
    await db
      .prepare(
        `INSERT INTO photo_faces (item_id, event_id, faces) SELECT ?, e.id, ? FROM events e WHERE e.id = ? AND e.faces = 1
         AND (EXISTS (SELECT 1 FROM source_photos WHERE id = ?) OR EXISTS (SELECT 1 FROM strips WHERE id = ? AND deleted_at IS NULL))
         ON CONFLICT (item_id) DO UPDATE SET faces = excluded.faces`,
      )
      .bind(x.id, faces.map(packFace).join(" "), id, x.id, x.id)
      .run();
  }
  // The days count from the last photo. Written once an hour at most.
  const until = new Date(Date.now() + KEEP_DAYS * 86400_000);
  if (fresh && Date.parse(evt.faces_until) < until.getTime() - 3600_000) await db.prepare(`UPDATE events SET faces_until = ? WHERE id = ? AND faces = 1`).bind(until.toISOString(), id).run();
  return json({ ok: true });
}

/**
 * A guest's search. The selfie stays on the phone; its numbers are compared here and forgotten. The other way round
 * would hand everybody's numbers to whoever has the link. `off` takes the guest out of the search instead.
 */
export async function guestFaces(c: AccountContext): Promise<Response | null> {
  const { db, json, method, path } = c;
  const id = path.match(/^\/public\/faces\/([\w-]+)$/)?.[1];
  if (!id || method !== "POST") return null;
  const body = ((await c.request.json().catch(() => null)) || {}) as { faces?: unknown; after?: unknown; off?: unknown };
  const mine = (Array.isArray(body.faces) ? body.faces : []).slice(0, 3).map(readFace).filter((v): v is number[] => v !== null);
  if (!mine.length) return json({ error: "ไม่พบใบหน้าในรูปนี้" }, 400);
  const after = typeof body.after === "string" ? body.after.slice(0, 80) : "";
  const off = body.off === true;
  // Every guest at a venue shares one address, so this only stops a machine.
  if ((await tryCount(db, `face${off ? "-off" : ""}:${id}:${c.ip}`, 15 * 60)) > (off ? 60 : 1500)) return json({ error: "มีคนค้นหาพร้อมกันมาก รอสักครู่แล้วลองใหม่", code: "TOO_MANY" }, 429);
  const on = await db.prepare(`SELECT e.id FROM events e JOIN studios s ON s.id = e.studio_id WHERE e.id = ? AND e.faces = 1 AND e.faces_until >= ? AND e.archived_at IS NULL AND s.suspended_at = ''`).bind(id, new Date().toISOString()).first();
  if (!on) return json({ error: "งานนี้ปิดการค้นหาด้วยใบหน้าแล้ว", code: "FACES_OFF" }, 404);

  if (off && !after) {
    const n = await db.prepare(`SELECT COUNT(*) AS n FROM face_outs WHERE event_id = ?`).bind(id).first<{ n: number }>();
    if (Number(n?.n || 0) + mine.length > OUTS) return json({ error: "ตอนนี้เอาออกเองไม่ได้ แจ้งช่างภาพในงานได้เลย" }, 409);
    for (const v of mine) await db.prepare(`INSERT INTO face_outs (event_id, face) VALUES (?, ?)`).bind(id, packFace(v)).run();
  }
  const rows =
    (
      await db
        .prepare(
          `SELECT f.item_id, f.faces, s.uuid, s.deleted_at FROM photo_faces f LEFT JOIN strips s ON s.id = CASE WHEN f.item_id LIKE 'ph-%' THEN 'str-' || f.item_id ELSE f.item_id END
           WHERE f.event_id = ? AND f.item_id > ? ORDER BY f.item_id LIMIT ${PAGE}`,
        )
        .bind(id, after)
        .all<{ item_id: string; faces: string; uuid: string | null; deleted_at: string | null }>()
    ).results || [];
  const next = rows.length === PAGE ? rows[PAGE - 1].item_id : "";

  if (off) {
    for (const r of rows) {
      const all = listOf(r.faces);
      const left = all.filter((v) => !mine.some((m) => like(m, v) >= SURE));
      if (left.length !== all.length) await db.prepare(`UPDATE photo_faces SET faces = ? WHERE item_id = ?`).bind(left.map(packFace).join(" "), r.item_id).run();
    }
    return json({ ok: true, next });
  }
  const hits: { uuid: string; score: number }[] = [];
  const sum = new Array<number>(SIZE).fill(0);
  let strong = 0;
  for (const r of rows) {
    // Waiting, left out or hidden: guests cannot see it, so it is not found either.
    if (!r.uuid || r.deleted_at || !r.faces) continue;
    let best = -1;
    let face: number[] | null = null;
    for (const v of listOf(r.faces)) {
      for (const m of mine) {
        const k = like(m, v);
        if (k > best) {
          best = k;
          face = v;
        }
      }
    }
    if (best < MAYBE) continue;
    hits.push({ uuid: r.uuid, score: Math.round(best * 1000) / 1000 });
    if (best >= STRONG) {
      strong++;
      for (let i = 0; i < SIZE; i++) sum[i] += face![i];
    }
  }
  return json({ hits, next, ...(strong && { strong, sum: sum.map((x) => Math.round(x * 1000) / 1000) }) });
}
