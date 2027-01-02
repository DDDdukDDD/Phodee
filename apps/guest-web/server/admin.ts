// The page of the person who runs Phodee: how it is going, who is using it, and what is free.
// It shows numbers and accounts, never a customer's photos. Kept outside functions/ because every file there becomes a public route.
import { cleanOffer, OFFER, type Offer } from "../src/lib/offer";
import { type AccountContext } from "./accounts";
import { PAID_PLANS } from "./plans";

type Db = AccountContext["db"];

export const ADMIN_TABLES = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS admin_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    action TEXT NOT NULL,
    studio_id TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT ''
  )`,
];
export const ADMIN_COLUMNS: Array<[string, string, string]> = [
  ["studios", "suspended_at", "TEXT NOT NULL DEFAULT ''"],
  // The free first event: which one it is, and whether it may still be moved to another.
  ["studios", "first_event_id", "TEXT NOT NULL DEFAULT ''"],
  ["studios", "first_moves", "INTEGER NOT NULL DEFAULT 0"],
];

export async function readOffer(db: Db): Promise<Offer> {
  const row = await db.prepare(`SELECT value FROM settings WHERE key = 'offer'`).first<{ value: string }>();
  try {
    return cleanOffer(JSON.parse(row?.value || "{}"));
  } catch {
    return OFFER;
  }
}

/** Accounts are written down by studio, not by email, so a deleted account leaves no address behind. */
export async function note(db: Db, action: string, studioId = "", detail = ""): Promise<void> {
  await db
    .prepare(`INSERT INTO admin_log (at, action, studio_id, detail) VALUES (?, ?, ?, ?)`)
    .bind(new Date().toISOString(), action, studioId, detail.slice(0, 200))
    .run();
}

export interface AdminContext extends AccountContext {
  admin: boolean;
  /** The admin's own studio, which can be neither suspended nor deleted from here. */
  own: string;
  openEvent: (eventId: string, plan: string) => Promise<boolean>;
  /** Deletes one event with its files. */
  removeFile: (key: string) => Promise<unknown>;
  removeEvent: (eventId: string) => Promise<void>;
  syncAlbum: (eventId: string) => Promise<void>;
  quotaBytes: number;
}

const DAY = 864e5;
/** Cards someone made or shared, without samples and demos. */
const REAL = `x.id NOT LIKE 'str-try-%' AND x.id NOT LIKE 'str-demo-%'`;
const PAGE = 50;

export async function adminRoutes(c: AdminContext): Promise<Response | null> {
  const { db, json, method, path } = c;
  if (!path.startsWith("/manage/")) return null;
  // The same answer as for an address that does not exist.
  if (!c.admin) return json({ error: "Not found" }, 404);
  const body = async () => ((await c.request.json().catch(() => null)) || {}) as Record<string, unknown>;

  if (method === "GET" && path === "/manage/overview") {
    const weeks = await db
      .prepare(
        `WITH people AS (
           SELECT date(u.created_at, '+7 hours', 'weekday 0', '-6 days') AS week,
             EXISTS(SELECT 1 FROM strips x JOIN events e ON e.id = x.event_id WHERE e.studio_id = u.studio_id AND ${REAL}) AS made,
             EXISTS(SELECT 1 FROM strips x JOIN events e ON e.id = x.event_id WHERE e.studio_id = u.studio_id AND ${REAL} AND x.scan_count > 0) AS opened,
             (SELECT COUNT(DISTINCT x.event_id) FROM strips x JOIN events e ON e.id = x.event_id WHERE e.studio_id = u.studio_id AND ${REAL}) > 1 AS again,
             EXISTS(SELECT 1 FROM plan_requests r WHERE r.studio_id = u.studio_id) AS asked,
             EXISTS(SELECT 1 FROM plan_requests r WHERE r.studio_id = u.studio_id AND r.status = 'opened') AS paid
           FROM users u WHERE u.studio_id != ?
         )
         SELECT week, COUNT(*) AS joined, SUM(made) AS made, SUM(opened) AS opened, SUM(again) AS again, SUM(asked) AS asked, SUM(paid) AS paid
         FROM people GROUP BY week ORDER BY week DESC`,
      )
      .bind(c.own)
      .all<Record<string, number>>();
    const now = new Date().toISOString();
    const all = await db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM events WHERE archived_at IS NULL AND id NOT LIKE 'evt-demo-%') AS events,
           (SELECT COUNT(*) FROM events WHERE plan = 'first') AS firstEvents,
           (SELECT COUNT(*) FROM source_photos WHERE created_at > ? AND origin != 'demo') AS photos7,
           (SELECT COUNT(*) FROM strips x WHERE created_at > ? AND ${REAL}) AS cards7,
           (SELECT COALESCE(SUM(size_bytes), 0) FROM source_photos) + (SELECT COALESCE(SUM(strip_bytes + print_bytes), 0) FROM strips WHERE deleted_at IS NULL) AS usedBytes`,
      )
      .bind(new Date(Date.now() - 7 * DAY).toISOString(), new Date(Date.now() - 7 * DAY).toISOString())
      .first<Record<string, number>>();
    const rows = weeks.results || [];
    const sum = (k: string) => rows.reduce((n, r) => n + Number(r[k] || 0), 0);
    return json({
      total: { joined: sum("joined"), made: sum("made"), opened: sum("opened"), again: sum("again"), asked: sum("asked"), paid: sum("paid") },
      weeks: rows.slice(0, 8),
      ...all,
      quotaBytes: c.quotaBytes,
      at: now,
    });
  }

  if (method === "GET" && path === "/manage/members") {
    const url = new URL(c.request.url);
    const q = (url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80);
    const from = Math.max(0, Math.floor(Number(url.searchParams.get("from")) || 0));
    const where = q ? `WHERE instr(lower(u.email), ?) > 0 OR instr(lower(s.name), ?) > 0` : "";
    const args = q ? [q, q] : [];
    const count = await db.prepare(`SELECT COUNT(*) AS n FROM users u JOIN studios s ON s.id = u.studio_id ${where}`).bind(...args).first<{ n: number }>();
    const { results } = await db
      .prepare(
        `SELECT u.id, u.email, u.created_at AS createdAt, s.name, s.suspended_at AS suspendedAt, u.studio_id = ? AS own,
           (SELECT COUNT(*) FROM events e WHERE e.studio_id = s.id) AS events,
           (SELECT COUNT(*) FROM strips x JOIN events e ON e.id = x.event_id WHERE e.studio_id = s.id AND ${REAL}) AS cards,
           (SELECT COUNT(*) FROM plan_requests r WHERE r.studio_id = s.id AND r.status = 'opened') AS paid,
           (SELECT MAX(p.created_at) FROM source_photos p JOIN events e ON e.id = p.event_id WHERE e.studio_id = s.id AND p.origin != 'demo') AS lastPhoto
         FROM users u JOIN studios s ON s.id = u.studio_id ${where}
         ORDER BY u.created_at DESC, u.id LIMIT ${PAGE} OFFSET ${from}`,
      )
      .bind(c.own, ...args)
      .all();
    const members = results || [];
    return json({ members, total: Number(count?.n || 0), next: from + members.length < Number(count?.n || 0) ? from + members.length : null });
  }

  const one = path.match(/^\/manage\/members\/([\w-]+)(?:\/(suspend|delete))?$/);
  if (one) {
    const user = await db
      .prepare(`SELECT u.id, u.email, u.studio_id FROM users u WHERE u.id = ?`)
      .bind(one[1])
      .first<{ id: string; email: string; studio_id: string }>();
    if (!user) return json({ error: "ไม่พบสมาชิกนี้แล้ว" }, 404);
    if (method === "GET" && !one[2]) {
      const { results } = await db
        .prepare(
          `SELECT e.id, e.name, e.date_text AS dateText, e.plan, e.expires_at AS expiresAt, e.archived_at AS archivedAt,
             (SELECT COUNT(*) FROM source_photos p WHERE p.event_id = e.id) AS photos,
             (SELECT COUNT(*) FROM strips x WHERE x.event_id = e.id AND ${REAL}) AS cards
           FROM events e WHERE e.studio_id = ? ORDER BY e.created_at DESC LIMIT 100`,
        )
        .bind(user.studio_id)
        .all();
      return json({ events: results || [] });
    }
    if (method === "POST" && one[2]) {
      if (user.studio_id === c.own) return json({ error: "นี่คือบัญชีของคุณเอง ทำจากหน้านี้ไม่ได้" }, 400);
      const b = await body();
      if (one[2] === "suspend") {
        const on = b.on === true;
        await db.prepare(`UPDATE studios SET suspended_at = ? WHERE id = ?`).bind(on ? new Date().toISOString() : "", user.studio_id).run();
        if (on) await db.prepare(`DELETE FROM sessions WHERE studio_id = ?`).bind(user.studio_id).run();
        await note(db, on ? "ระงับบัญชี" : "เลิกระงับบัญชี", user.studio_id);
        return json({ ok: true });
      }
      // Typed by hand, so the wrong row cannot be deleted with one press.
      if (String(b.email || "").trim().toLowerCase() !== user.email) return json({ error: "อีเมลไม่ตรงกับบัญชีนี้" }, 400);
      // Closed first, so nothing new arrives while it is being emptied.
      const closed = await db.prepare(`UPDATE studios SET suspended_at = ? WHERE id = ? AND suspended_at = ''`).bind(new Date().toISOString(), user.studio_id).run();
      await db.prepare(`DELETE FROM sessions WHERE studio_id = ?`).bind(user.studio_id).run();
      if (closed.meta?.changes) await note(db, "เริ่มลบบัญชี", user.studio_id);
      // One event at a time: a big account would take longer than one request may last. The page asks again until none is left.
      const next = await db.prepare(`SELECT id FROM events WHERE studio_id = ? LIMIT 1`).bind(user.studio_id).first<{ id: string }>();
      if (next) await c.removeEvent(next.id);
      const left = await db.prepare(`SELECT COUNT(*) AS n FROM events WHERE studio_id = ?`).bind(user.studio_id).first<{ n: number }>();
      if (Number(left?.n || 0) > 0) return json({ left: Number(left!.n) });
      for (const table of ["plan_requests", "phone_links", "sessions", "event_people", "event_invites"]) await db.prepare(`DELETE FROM ${table} WHERE studio_id = ?`).bind(user.studio_id).run();
      await db.prepare(`DELETE FROM devices WHERE user_id = ?`).bind(user.id).run();
      await db.prepare(`DELETE FROM login_codes WHERE email = ?`).bind(user.email).run();
      await db.prepare(`DELETE FROM auth_attempts WHERE ip = ? OR instr(ip, ?) > 0`).bind(`code:${user.email}`, user.studio_id).run();
      const mark = await db.prepare(`SELECT mark_key FROM studios WHERE id = ?`).bind(user.studio_id).first<{ mark_key: string }>();
      if (mark?.mark_key) await c.removeFile(mark.mark_key);
      await db.prepare(`DELETE FROM studios WHERE id = ?`).bind(user.studio_id).run();
      await db.prepare(`DELETE FROM users WHERE id = ?`).bind(user.id).run();
      await note(db, "ลบบัญชีแล้ว", user.studio_id);
      return json({ left: 0 });
    }
  }

  const act = path.match(/^\/manage\/events\/([\w-]+)\/(open|extend)$/);
  if (method === "POST" && act) {
    const event = await db
      .prepare(`SELECT id, name, studio_id, expires_at, archived_at, retention_days FROM events WHERE id = ?`)
      .bind(act[1])
      .first<{ id: string; name: string; studio_id: string; expires_at: string | null; archived_at: string | null; retention_days: number }>();
    if (!event) return json({ error: "ไม่พบงานนี้แล้ว" }, 404);
    if (event.archived_at) return json({ error: "รูปของงานนี้ถูกลบไปแล้ว" }, 409);
    const b = await body();
    if (act[2] === "open") {
      const plan = String(b.plan || "");
      if (!Object.hasOwn(PAID_PLANS, plan)) return json({ error: "ไม่รู้จักแพ็กเกจนี้" }, 400);
      await c.openEvent(event.id, plan);
      await db.prepare(`UPDATE plan_requests SET status = 'declined', done_at = ? WHERE event_id = ? AND status = 'waiting'`).bind(new Date().toISOString(), event.id).run();
      await note(db, "เปิดงานให้ฟรี", event.studio_id, `${event.id} ${plan}`);
      return json({ ok: true });
    }
    if (!event.expires_at) return json({ error: "งานนี้ยังไม่มีวันลบรูป จึงยังไม่ต้องต่อ" }, 409);
    const days = [7, 30].includes(Number(b.days)) ? Number(b.days) : 7;
    const until = new Date(Math.max(Date.now(), Date.parse(event.expires_at)) + days * DAY).toISOString();
    await db.prepare(`UPDATE events SET expires_at = ?, retention_days = retention_days + ? WHERE id = ?`).bind(until, days, event.id).run();
    await c.syncAlbum(event.id);
    await note(db, `ต่อวันเก็บรูป ${days} วัน`, event.studio_id, event.id);
    return json({ ok: true, expiresAt: until });
  }

  if (path === "/manage/settings") {
    const now = await readOffer(db);
    if (method === "PATCH") {
      const b = await body();
      const next = cleanOffer(b, now);
      if (typeof b.line === "string" && b.line.trim() !== next.line) return json({ error: "ชื่อ LINE ใช้ได้เฉพาะ a-z 0-9 . _ - เช่น @phodee" }, 400);
      if (typeof b.email === "string" && b.email.trim() !== next.email) return json({ error: "อีเมลติดต่อไม่ถูกต้อง เช่น hello@phodee.com" }, 400);
      const changed = (Object.keys(next) as Array<keyof Offer>).filter((k) => next[k] !== now[k]);
      if (changed.length) {
        await db.prepare(`INSERT INTO settings (key, value) VALUES ('offer', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(JSON.stringify(next)).run();
        await note(db, "แก้การตั้งค่า", "", changed.map((k) => `${k}: ${now[k] === "" ? "-" : now[k]} → ${next[k] === "" ? "-" : next[k]}`).join(", "));
      }
      return json({ offer: next });
    }
    if (method === "GET") {
      const { results } = await db
        .prepare(`SELECT l.id, l.at, l.action, l.detail, u.email FROM admin_log l LEFT JOIN users u ON u.studio_id = l.studio_id AND l.studio_id != '' ORDER BY l.id DESC LIMIT 50`)
        .all();
      return json({ offer: now, log: results || [] });
    }
  }
  return json({ error: "Not found" }, 404);
}
