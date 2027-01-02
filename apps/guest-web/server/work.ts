// One event, several duties: who photographs what, which photos guests see, and the practice run before the day.
// Kept outside functions/ because every file there becomes a public route.
import { type AccountContext, tryCount } from "./accounts";

type Db = AccountContext["db"];

/** backdrop: guests see each photo at once. roam: photos wait to be chosen. booth: photos for cards only. */
export const DUTIES = ["backdrop", "roam", "booth"] as const;
export type Duty = (typeof DUTIES)[number];
export const isDuty = (v: unknown): v is Duty => typeof v === "string" && (DUTIES as readonly string[]).includes(v);

export const WORK_TABLES = [
  // One QR per duty. Making a new one closes the old.
  `CREATE TABLE IF NOT EXISTS event_invites (
    code TEXT PRIMARY KEY,
    studio_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    duty TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_event_invites_duty ON event_invites (event_id, duty)`,
  `CREATE TABLE IF NOT EXISTS event_people (
    id TEXT PRIMARY KEY,
    studio_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    duty TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    left_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_event_people_event ON event_people (event_id)`,
];
export const WORK_COLUMNS: Array<[string, string, string]> = [
  // Empty for events made before duties existed; those keep working as they did.
  ["events", "duties", "TEXT NOT NULL DEFAULT ''"],
  ["events", "roam_auto", "INTEGER NOT NULL DEFAULT 0"],
  ["events", "delivered_at", "TEXT NOT NULL DEFAULT ''"],
  ["events", "cover_text", "TEXT NOT NULL DEFAULT ''"],
  ["events", "practice", "TEXT NOT NULL DEFAULT ''"],
  ["source_photos", "duty", "TEXT NOT NULL DEFAULT ''"],
  ["source_photos", "person_id", "TEXT NOT NULL DEFAULT ''"],
  ["source_photos", "taken_at", "TEXT NOT NULL DEFAULT ''"],
  // 1 = guests may see it, 0 = waiting to be chosen, -1 = left out by the team.
  ["source_photos", "released", "INTEGER NOT NULL DEFAULT 0"],
  ["sessions", "person_id", "TEXT NOT NULL DEFAULT ''"],
  // The guests' album file is written at most every few seconds once an event is big.
  ["events", "album_at", "INTEGER NOT NULL DEFAULT 0"],
  ["events", "album_due", "INTEGER NOT NULL DEFAULT 0"],
  ["studios", "photographer", "TEXT NOT NULL DEFAULT ''"],
  ["studios", "phone", "TEXT NOT NULL DEFAULT ''"],
  ["studios", "line_id", "TEXT NOT NULL DEFAULT ''"],
  ["studios", "contact_on", "INTEGER NOT NULL DEFAULT 1"],
  ["studios", "mark_key", "TEXT NOT NULL DEFAULT ''"],
  // Full files and video, for the customer. Kept off the guests' album: everyone with the QR can open that.
  ["events", "links", "TEXT NOT NULL DEFAULT ''"],
  // What kind of event it is in the studio's own words, when none of ours fits.
  ["events", "kind_name", "TEXT NOT NULL DEFAULT ''"],
];

/** The person behind a team photographer's sign-in: one event, one duty. */
export interface Member {
  id: string;
  name: string;
  eventId: string;
  duty: Duty;
}

export async function memberOf(db: Db, personId: string): Promise<Member | null> {
  const r = await db
    .prepare(`SELECT id, name, event_id, duty FROM event_people WHERE id = ? AND left_at = ''`)
    .bind(personId)
    .first<{ id: string; name: string; event_id: string; duty: string }>();
  return r && isDuty(r.duty) ? { id: r.id, name: r.name, eventId: r.event_id, duty: r.duty } : null;
}

export const readDuties = (raw: unknown): Duty[] => {
  const has = String(raw || "").split(",");
  return DUTIES.filter((d) => has.includes(d));
};
export const cleanDuties = (v: unknown): Duty[] | null => {
  if (!Array.isArray(v)) return null;
  const list = DUTIES.filter((d) => v.includes(d));
  return list.length ? list : null;
};

/** What a new photo of this duty starts as: seen at once, or waiting. */
export const startsReleased = (duty: string, auto: boolean) => (duty === "backdrop" || (duty === "roam" && auto) ? 1 : 0);

/** When the camera says the photo was taken. Clocks set wrong by years are not believed. */
export function takenAt(v: unknown, now = Date.now()): string {
  const t = Date.parse(String(v || ""));
  return Number.isFinite(t) && t > now - 400 * 864e5 && t < now + 36e5 ? new Date(t).toISOString() : new Date(now).toISOString();
}

/** What guests may see of the studio. Nothing when the owner ticked it off. */
export function cleanContact(b: Record<string, unknown>) {
  return {
    photographer: text(b.photographer, 60),
    phone: text(b.phone, 30).replace(/[^\d+\-() ]/g, ""),
    lineId: text(b.lineId, 40).replace(/[^\w@.\-]/g, ""),
    contactOn: b.contactOn !== false,
  };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Where and how the words sit on the cover. */
export function cleanCoverText(raw: unknown) {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number, other: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(max, Math.max(min, Number(v))) : other);
  return {
    words: text(b.words, 80),
    font: ["plain", "hand", "grand", "classic", "cute"].includes(String(b.font)) ? String(b.font) : "hand",
    color: /^#[0-9a-fA-F]{6}$/.test(String(b.color)) ? String(b.color) : "#ffffff",
    size: num(b.size, 0.5, 2, 1),
    x: num(b.x, 0, 100, 50),
    y: num(b.y, 0, 100, 78),
    /** Which part of the picture shows, from top to bottom. */
    shift: num(b.shift, 0, 100, 50),
  };
}
export function readCoverText(raw: unknown) {
  try {
    return raw ? cleanCoverText(JSON.parse(String(raw))) : null;
  } catch {
    return null;
  }
}

/** Links the customer gets with the album. Only real web addresses. */
export function cleanLinks(raw: unknown) {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const link = (v: unknown) => (/^https:\/\/[^\s"'<>]+$/i.test(text(v, 500)) ? text(v, 500) : "");
  return { full: link(b.full), video: link(b.video) };
}
export function readLinks(raw: unknown) {
  try {
    return cleanLinks(JSON.parse(String(raw || "{}")));
  } catch {
    return cleanLinks({});
  }
}

/** The practice run: what has been tried, and when. */
export type Practice = Partial<Record<"camera" | "net" | "scan", string>> & {
  speed?: number;
  /** Seconds from the picture being saved to it showing on the guest's phone. */
  reach?: number;
};
/** The photo being timed waits here until the guest's phone says it has it. Another may take its place after this long. */
const SHOT_MS = 60_000;

/** A practice photo starts the clock. `age`: how long ago the camera saved it, as told by the sending device. */
export async function startShot(db: Db, eventId: string, raw: unknown, photoId: string, came: number, age: unknown): Promise<void> {
  const p = readPractice(raw) as Practice & { shot?: { at: number } };
  if (!p.scan || p.reach || (p.shot && came - p.shot.at < SHOT_MS)) return;
  const ago = Number(age);
  // An old picture chosen by hand counts from when it was sent.
  const at = came - (ago > 0 && ago < SHOT_MS ? Math.round(ago) : 0);
  await db.prepare(`UPDATE events SET practice = json_set(practice, '$.shot', json(?)) WHERE id = ?`).bind(JSON.stringify({ id: photoId, at }), eventId).run();
}
export function readPractice(raw: unknown): Practice {
  try {
    const p = JSON.parse(String(raw || "{}"));
    return p && typeof p === "object" ? p : {};
  } catch {
    return {};
  }
}

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const iso = () => new Date().toISOString();

/** A few routes a team photographer may use, all inside their own event. Everything else is refused before it is looked at. */
export function memberMay(m: Member, method: string, path: string): boolean {
  const own = `/events/${m.eventId}`;
  if (method === "GET") {
    return ["/events", `${own}/photos`, `${own}/work`, `${own}/faces`, "/print-queue", "/bridge/status", "/luts"].includes(path) || /^\/luts\/lut-[a-f0-9]+$/.test(path) || (m.duty === "booth" && [`${own}/strips`, `${own}/logo`].includes(path)) || path.startsWith(`/media/private/events/${m.eventId}/`);
  }
  if (method !== "POST") return false;
  if (path === `${own}/photos` || path === `${own}/share` || path === `${own}/faces` || path === "/speed") return true;
  // Only their own duty's photos: the route itself checks whose photo it is.
  if (/^\/photos\/[\w-]+\/(edit|original)$/.test(path)) return true;
  if (m.duty !== "booth") return path === `${own}/release`;
  return [`${own}/strips`, `${own}/style`].includes(path);
}

/** Open to everyone: reading an invite, joining with a name, and the guest's side of the practice run. */
export async function joinRoutes(
  c: AccountContext,
  start: (studioId: string, personId: string) => Promise<Record<string, string>>,
): Promise<Response | null> {
  const { db, json, method, path } = c;
  const invite = path.match(/^\/public\/crew\/([a-f0-9]{24})$/)?.[1];
  if (invite) {
    if ((await tryCount(db, `crew:${c.ip}`, 15 * 60)) > 60) return json({ error: "ลองหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่", code: "TOO_MANY" }, 429);
    const row = await db
      .prepare(
        `SELECT i.studio_id, i.event_id, i.duty, e.name, e.date_text, s.name AS studio FROM event_invites i
         JOIN events e ON e.id = i.event_id JOIN studios s ON s.id = i.studio_id
         WHERE i.code = ? AND e.archived_at IS NULL AND s.suspended_at = ''`,
      )
      .bind(invite)
      .first<{ studio_id: string; event_id: string; duty: string; name: string; date_text: string; studio: string }>();
    if (!row) return json({ error: "QR นี้ใช้ไม่ได้แล้ว ขอ QR ใหม่จากช่างหลัก", code: "INVITE_GONE" }, 404);
    if (method === "GET") return json({ event: row.name, dateText: row.date_text, studio: row.studio, duty: row.duty });
    if (method === "POST") {
      const here = await c.current();
      if (here) return json({ error: "เครื่องนี้เข้า Studio อยู่แล้ว ออกจากระบบก่อน แล้วสแกนใหม่", code: "SIGNED_IN" }, 409);
      const name = text(((await c.request.json().catch(() => null)) || ({} as any)).name, 40);
      if (!name) return json({ error: "ใส่ชื่อของคุณก่อน" }, 400);
      const count = await db.prepare(`SELECT COUNT(*) AS n FROM event_people WHERE event_id = ?`).bind(row.event_id).first<{ n: number }>();
      if (Number(count?.n || 0) >= 40) return json({ error: "งานนี้มีคนเข้าทีมครบแล้ว แจ้งช่างหลัก" }, 409);
      const id = `per-${hex(8)}`;
      await db
        .prepare(`INSERT INTO event_people (id, studio_id, event_id, duty, name, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(id, row.studio_id, row.event_id, row.duty, name, iso())
        .run();
      return json({ ok: true, eventId: row.event_id, duty: row.duty }, 201, await start(row.studio_id, id));
    }
    return null;
  }
  // The phone that scanned the practice QR says it arrived. Knowing the event is not enough: the code must match.
  const scanned = path.match(/^\/public\/practice\/([\w-]{8,64})\/([a-f0-9]{16})$/);
  if (method === "POST" && scanned) {
    if ((await tryCount(db, `practice:${c.ip}`, 15 * 60)) > 60) return json({ ok: false }, 429);
    const row = await db.prepare(`SELECT practice FROM events WHERE id = ? AND archived_at IS NULL`).bind(scanned[1]).first<{ practice: string }>();
    const p = readPractice(row?.practice) as Practice & { code?: string };
    if (!row || p.code !== scanned[2]) return json({ ok: false }, 404);
    const { uuid } = ((await c.request.json().catch(() => null)) || {}) as { uuid?: unknown };
    if (!uuid) {
      await db.prepare(`UPDATE events SET practice = json_set(practice, '$.scan', ?) WHERE id = ?`).bind(iso(), scanned[1]).run();
      return json({ ok: true });
    }
    // A new photo is on the phone's screen. Only the one being timed counts.
    const { shot } = p as { shot?: { id: string; at: number } };
    const strip = shot && (await db.prepare(`SELECT id FROM strips WHERE event_id = ? AND uuid = ?`).bind(scanned[1], String(uuid)).first<{ id: string }>());
    if (!shot || strip?.id !== `str-${shot.id}`) return json({ ok: true });
    const reach = Math.max(0.1, Math.round((Date.now() - shot.at) / 100) / 10);
    await db
      .prepare(`UPDATE events SET practice = json_set(json_remove(practice, '$.shot'), '$.reach', ?) WHERE id = ? AND json_extract(practice, '$.shot.id') = ?`)
      .bind(reach, scanned[1], shot.id)
      .run();
    return json({ ok: true });
  }
  return null;
}

export interface WorkContext extends AccountContext {
  session: { role: "owner" | "staff"; studioId: string; member: Member | null };
  syncAlbum: (eventId: string) => Promise<void>;
  /** Takes a photo's public copies away. */
  unshare: (eventId: string, photoIds: string[]) => Promise<void>;
}

/** The event's work page: counts, team, choosing photos, inviting, and the practice run. */
export async function workRoutes(c: WorkContext): Promise<Response | null> {
  const { db, json, method, path, session } = c;
  const { member } = session;

  // Measures the line with throwaway bytes. Nothing is kept.
  if (method === "POST" && path === "/speed") {
    const bytes = (await c.request.arrayBuffer()).byteLength;
    return bytes > 3 * 1024 * 1024 ? json({ error: "ใหญ่เกินไป" }, 413) : json({ bytes });
  }

  const m = path.match(/^\/events\/([\w-]+)\/(work|release|crew|practice|delivered)$/);
  if (!m) return null;
  const [, eventId, what] = m;
  const event = await db
    .prepare(`SELECT id, duties, roam_auto, practice, archived_at, album_due FROM events WHERE id = ? AND studio_id = ?`)
    .bind(eventId, session.studioId)
    .first<{ id: string; duties: string; roam_auto: number; practice: string; archived_at: string | null; album_due: number }>();
  if (!event) return json({ error: "ไม่พบงานนี้" }, 404);
  const body = async () => ((await c.request.json().catch(() => null)) || {}) as Record<string, unknown>;

  if (method === "GET" && what === "work") {
    // Photos that arrived in a rush since the album was last written.
    if (event.album_due) await c.syncAlbum(eventId);
    const { results: rows } = await db
      .prepare(
        `SELECT duty, person_id, released, COUNT(*) AS n, MAX(created_at) AS last FROM source_photos
         WHERE event_id = ?${member ? " AND duty = ?" : ""} GROUP BY duty, person_id, released`,
      )
      .bind(eventId, ...(member ? [member.duty] : []))
      .all<{ duty: string; person_id: string; released: number; n: number; last: string }>();
    const { results: people } = await db
      .prepare(`SELECT id, name, duty, created_at, left_at FROM event_people WHERE event_id = ?${member ? " AND duty = ?" : ""} ORDER BY created_at`)
      .bind(eventId, ...(member ? [member.duty] : []))
      .all<{ id: string; name: string; duty: string; created_at: string; left_at: string }>();
    const counts = (rows || []).map((r) => ({ duty: r.duty, person: r.person_id, state: Number(r.released) < 0 ? "hidden" : Number(r.released) ? "out" : "wait", n: Number(r.n), last: r.last }));
    const of = (id: string) => counts.filter((x) => x.person === id);
    return json({
      counts,
      people: (people || []).map((p) => ({
        id: p.id,
        name: p.name,
        duty: p.duty,
        left: Boolean(p.left_at),
        photos: of(p.id).reduce((n, x) => n + x.n, 0),
        lastAt: of(p.id).map((x) => x.last).sort().pop() || null,
      })),
      practice: session.role === "owner" ? (({ code: _, shot: _s, ...p }: Practice & { code?: string; shot?: unknown }) => p)(readPractice(event.practice)) : {},
      at: iso(),
    });
  }

  if (method === "POST" && what === "release") {
    const b = await body();
    const state = b.to === "out" ? 1 : b.to === "hidden" ? -1 : b.to === "wait" ? 0 : null;
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).slice(0, 5000);
    if (state === null || (!ids.length && b.all !== true)) return json({ error: "เลือกรูปก่อน" }, 400);
    const duty = member ? member.duty : "";
    const pick = b.all === true ? `duty = 'roam' AND released = 0` : `id IN (SELECT value FROM json_each(?))${duty ? " AND duty = ?" : ""}`;
    const args = b.all === true ? [] : [JSON.stringify(ids), ...(duty ? [duty] : [])];
    // Photos for cards only never reach the album from here.
    const done = await db
      .prepare(`UPDATE source_photos SET released = ? WHERE event_id = ? AND duty IN ('backdrop', 'roam') AND ${pick}`)
      .bind(state, eventId, ...args)
      .run();
    if (state !== 1 && ids.length) {
      const { results } = await db
        .prepare(`SELECT id FROM source_photos WHERE event_id = ? AND released != 1 AND duty IN ('backdrop', 'roam') AND id IN (SELECT value FROM json_each(?))`)
        .bind(eventId, JSON.stringify(ids))
        .all<{ id: string }>();
      await c.unshare(eventId, (results || []).map((r) => r.id));
    }
    // Chosen by hand first: the time somebody spent looking is not the system's.
    if (state === 1 && event.practice.includes('"shot"')) await db.prepare(`UPDATE events SET practice = json_set(practice, '$.shot.at', ?) WHERE id = ?`).bind(Date.now(), eventId).run();
    // Released photos are copied to the guests by the share route, a few at a time.
    return json({ changed: done.meta?.changes ?? 0 });
  }

  // From here on, the owner only.
  if (session.role !== "owner") return json({ error: "เฉพาะช่างหลักที่ทำส่วนนี้ได้" }, 403);

  if (what === "crew" && (method === "POST" || method === "DELETE")) {
    const b = await body();
    if (method === "DELETE") {
      const id = String(b.person || "");
      const out = await db.prepare(`UPDATE event_people SET left_at = ? WHERE id = ? AND event_id = ? AND left_at = ''`).bind(iso(), id, eventId).run();
      if (!out.meta?.changes) return json({ error: "ไม่พบช่างคนนี้ในงาน" }, 404);
      await db.prepare(`DELETE FROM sessions WHERE person_id = ?`).bind(id).run();
      const was = await db.prepare(`SELECT duty FROM event_people WHERE id = ?`).bind(id).first<{ duty: string }>();
      // The person still has the old QR, so it must stop working too.
      await db.prepare(`DELETE FROM event_invites WHERE event_id = ? AND duty = ?`).bind(eventId, was?.duty || "").run();
      return json({ ok: true });
    }
    if (!isDuty(b.duty) || !readDuties(event.duties).includes(b.duty)) return json({ error: "งานนี้ไม่มีหน้าที่นี้" }, 400);
    if (event.archived_at) return json({ error: "งานนี้ปิดแล้ว" }, 409);
    if (b.fresh === true) await db.prepare(`DELETE FROM event_invites WHERE event_id = ? AND duty = ?`).bind(eventId, b.duty).run();
    await db
      .prepare(`INSERT OR IGNORE INTO event_invites (code, studio_id, event_id, duty, created_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(hex(12), session.studioId, eventId, b.duty, iso())
      .run();
    const row = await db.prepare(`SELECT code FROM event_invites WHERE event_id = ? AND duty = ?`).bind(eventId, b.duty).first<{ code: string }>();
    return json({ code: row!.code });
  }

  if (method === "POST" && what === "practice") {
    const b = await body();
    const p = readPractice(event.practice) as Practice & { code?: string };
    p.code ||= hex(8);
    if (b.done === "camera") p.camera = iso();
    if (b.done === "net") {
      p.net = iso();
      p.speed = Math.max(0, Math.min(1e6, Math.round(Number(b.speed) || 0)));
    }
    // Trying again starts from nothing, with a new QR.
    const next = b.again === true ? { code: hex(8) } : p;
    if (b.again === "reach") for (const k of ["reach", "shot"]) delete (p as Record<string, unknown>)[k];
    await db.prepare(`UPDATE events SET practice = ? WHERE id = ?`).bind(JSON.stringify(next), eventId).run();
    return json({ practice: next });
  }

  if (method === "POST" && what === "delivered") {
    const on = (await body()).on !== false;
    await db.prepare(`UPDATE events SET delivered_at = ? WHERE id = ?`).bind(on ? iso() : "", eventId).run();
    return json({ deliveredAt: on ? iso() : null });
  }
  return null;
}
