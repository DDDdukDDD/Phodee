// Opening an event for real. An owner can only ask; the person who runs Phodee opens it after being paid.
// Kept outside functions/ because every file there becomes a public route.
import { baht, PACK, PRICE } from "../src/lib/prices";
import { tryCount, type AccountContext } from "./accounts";
import { note } from "./admin";
import type { Notice } from "./email";

export const PLAN_TABLES = [
  `CREATE TABLE IF NOT EXISTS plan_requests (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    studio_id TEXT NOT NULL,
    event_name TEXT NOT NULL,
    plan TEXT NOT NULL,
    contact TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting',
    created_at TEXT NOT NULL,
    done_at TEXT
  )`,
  // One open request per event, however many times the button is pressed.
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_plan_requests_waiting ON plan_requests (event_id) WHERE status = 'waiting'`,
];

export const PAID_PLANS: Record<string, string> = {
  signature: `Signature ${baht(PRICE.signature)}`,
  brand: `Brand ${baht(PRICE.brand)}`,
  pack: `เหมา ${PACK} งาน ${baht(PRICE.pack)}`,
  // No longer sold. Kept so a request made before can still be opened.
  company: "งานบริษัท",
};
const ASKS_PER_DAY = 10;
const DAY = 24 * 60 * 60;

const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const now = () => new Date().toISOString();
const newId = () => `ask-${crypto.randomUUID().slice(0, 13)}`;

/** The email of the one person who may open events, from the secret ADMIN_EMAIL. Empty means nobody. */
export const adminEmail = (env: { ADMIN_EMAIL?: string }) => (env.ADMIN_EMAIL || "").trim().toLowerCase();

/** Only an email sign-in counts: PINs and helper links can never open an event. */
export function isAdmin(env: { ADMIN_EMAIL?: string }, session: { role: string; email: string }): boolean {
  const admin = adminEmail(env);
  return admin !== "" && session.role === "owner" && session.email === admin;
}

export interface PlanContext extends AccountContext {
  session: { role: string; studioId: string; email: string };
  admin: boolean;
  /** Moves the event to the plan. False when the event is gone. */
  openEvent: (eventId: string, plan: string) => Promise<boolean>;
  /** Tells the person who runs Phodee. Never delays or fails the request. */
  tell: (notice: Notice) => Promise<void>;
}

export async function planRoutes(c: PlanContext): Promise<Response | null> {
  const { db, json, method, path, session } = c;

  const ask = path.match(/^\/events\/([\w-]+)\/plan$/);
  if (ask && (method === "POST" || method === "DELETE")) {
    if (session.role !== "owner") return json({ error: "เฉพาะเจ้าของที่ขอเปิดงานจริงได้" }, 403);
    const event = await db
      .prepare(`SELECT id, name, plan FROM events WHERE id = ? AND studio_id = ?`)
      .bind(ask[1], session.studioId)
      .first<{ id: string; name: string; plan: string }>();
    if (!event) return json({ error: "ไม่พบงานนี้" }, 404);
    if (method === "DELETE") {
      await db.prepare(`DELETE FROM plan_requests WHERE event_id = ? AND status = 'waiting'`).bind(event.id).run();
      return json({ ok: true });
    }
    const body = ((await c.request.json().catch(() => null)) || {}) as Record<string, unknown>;
    const plan = String(body.plan || "");
    if (!Object.hasOwn(PAID_PLANS, plan) || plan === "company") return json({ error: "ไม่รู้จักแพ็กเกจนี้" }, 400);
    if (plan === event.plan) return json({ error: "งานนี้ใช้แพ็กเกจนี้อยู่แล้ว" }, 400);
    const contact = text(body.contact, 100);
    if (contact.length < 3) return json({ error: "ใส่เบอร์โทรหรือ LINE ID ให้เราติดต่อกลับ" }, 400);
    if ((await tryCount(db, `plan:${session.studioId}`, DAY)) > ASKS_PER_DAY) {
      return json({ error: "ส่งคำขอบ่อยเกินไป กรุณาลองใหม่พรุ่งนี้" }, 429);
    }
    const added = await db
      .prepare(
        `INSERT OR IGNORE INTO plan_requests (id, event_id, studio_id, event_name, plan, contact, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(newId(), event.id, session.studioId, event.name, plan, contact, now())
      .run();
    if (!added.meta?.changes) {
      await db
        .prepare(`UPDATE plan_requests SET plan = ?, contact = ?, event_name = ? WHERE event_id = ? AND status = 'waiting'`)
        .bind(plan, contact, event.name, event.id)
        .run();
      return json({ ok: true, plan });
    }
    const studio = await db.prepare(`SELECT name FROM studios WHERE id = ?`).bind(session.studioId).first<{ name: string }>();
    await c.tell({
      subject: `คำขอเปิดงาน: ${text(event.name, 60)}`,
      text: [
        `ร้าน: ${text(studio?.name, 100) || "-"}`,
        `งาน: ${text(event.name, 100)}`,
        `แพ็กเกจ: ${PAID_PLANS[plan]}`,
        `ติดต่อกลับ: ${contact}`,
        `อีเมล: ${session.email || "-"}`,
        "",
        "เมื่อได้รับเงินแล้ว เปิดงานได้ที่ https://www.phodee.com/studio เมนู “คำขอ”",
      ].join("\n"),
    });
    return json({ ok: true, plan }, 201);
  }

  if (path !== "/plan-requests" && !path.startsWith("/plan-requests/")) return null;
  // The same answer as for an address that does not exist.
  if (!c.admin) return json({ error: "Not found" }, 404);

  if (method === "GET" && path === "/plan-requests") {
    const { results } = await db
      .prepare(
        `SELECT r.id, r.event_name AS eventName, r.plan, r.contact, r.status, r.created_at AS createdAt, r.done_at AS doneAt,
           s.name AS studio, e.plan AS nowPlan, e.expires_at AS expiresAt, e.archived_at AS archivedAt,
           (SELECT u.email FROM users u WHERE u.studio_id = r.studio_id LIMIT 1) AS email,
           (SELECT COUNT(*) FROM plan_requests p WHERE p.studio_id = r.studio_id AND p.plan = 'pack' AND p.status = 'opened' AND p.done_at > ?) AS packUsed
         FROM plan_requests r
         LEFT JOIN studios s ON s.id = r.studio_id
         LEFT JOIN events e ON e.id = r.event_id
         ORDER BY r.status = 'waiting' DESC, COALESCE(r.done_at, r.created_at) DESC LIMIT 200`,
      )
      .bind(new Date(Date.now() - 365 * DAY * 1000).toISOString())
      .all();
    return json({ requests: results || [] });
  }

  const act = path.match(/^\/plan-requests\/([\w-]+)\/(open|decline)$/);
  if (method === "POST" && act) {
    const row = await db
      .prepare(`SELECT event_id, plan, studio_id FROM plan_requests WHERE id = ? AND status = 'waiting'`)
      .bind(act[1])
      .first<{ event_id: string; plan: string; studio_id: string }>();
    if (!row) return json({ error: "คำขอนี้จัดการไปแล้ว หรือร้านยกเลิกแล้ว" }, 409);
    // The plan shown on the screen is the one paid for; the shop may have changed it since.
    const body = ((await c.request.json().catch(() => null)) || {}) as Record<string, unknown>;
    if (act[2] === "open") {
      if (body.plan !== row.plan) return json({ error: "ร้านเพิ่งเปลี่ยนแพ็กเกจ ตรวจอีกครั้งก่อนเปิด", code: "PLAN_CHANGED" }, 409);
      // Opening twice is harmless, so the event goes first and a cut-off request can simply be repeated.
      if (!(await c.openEvent(row.event_id, row.plan))) return json({ error: "ไม่พบงานนี้แล้ว" }, 404);
    }
    await db
      .prepare(`UPDATE plan_requests SET status = ?, done_at = ? WHERE id = ? AND status = 'waiting'`)
      .bind(act[2] === "open" ? "opened" : "declined", now(), act[1])
      .run();
    await note(db, act[2] === "open" ? "เปิดงานหลังรับเงิน" : "ไม่เปิดคำขอ", row.studio_id, `${row.event_id} ${row.plan}`);
    return json({ ok: true });
  }
  return json({ error: "Not found" }, 404);
}
