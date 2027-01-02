// Accounts: email codes for owners, an invite link plus PIN for helpers, and one studio per account.
// Kept outside functions/ because every file there becomes a public route.
import { EmailError } from "./email";

interface Statement {
  bind(...args: any[]): Statement;
  first<T = any>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
  all<T = any>(): Promise<{ results?: T[] }>;
}
interface Db {
  prepare(sql: string): Statement;
}

/** The studio of the PINs kept in Cloudflare. Only its owner runs the site itself. */
export const MAIN_STUDIO = "studio-default";

export const ACCOUNT_TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    studio_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS login_codes (
    email TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS phone_links (
    code_hash TEXT PRIMARY KEY,
    studio_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  )`,
  // A device its owner signed out of but asked to be remembered on: it comes back without a new code, once.
  `CREATE TABLE IF NOT EXISTS devices (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
];
export const ACCOUNT_COLUMNS: Array<[string, string, string]> = [
  ["studios", "invite_code", "TEXT NOT NULL DEFAULT ''"],
  ["studios", "staff_pin", "TEXT NOT NULL DEFAULT ''"],
  ["sessions", "user_id", "TEXT"],
];

const CODE_SEC = 10 * 60;
const CODE_TRIES = 5;
const RESEND_SEC = 60;
const HOUR = 60 * 60;
const PIN_TRIES = 5;
const PIN_WINDOW = 15 * 60;
/** Counted again each day the Studio is opened, so someone who uses Phodee is not asked for a code again on that device. */
const OWNER_SEC = 90 * 24 * HOUR;
const HELPER_SEC = 24 * HOUR;
const PHONE_SEC = 5 * 60;

const now = () => Math.floor(Date.now() / 1000);
const iso = () => new Date().toISOString();
const hex = (n: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const sixDigits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
async function sha(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}
const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(0, 12);
const cleanEmail = (v: unknown) => {
  const email = String(v ?? "").trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(email) ? email : "";
};

/** Adds one try and tells how many have been made in this window. One statement, so parallel tries all count. */
export async function tryCount(db: Db, key: string, windowSec: number): Promise<number> {
  const old = now() - windowSec;
  await db
    .prepare(
      `INSERT INTO auth_attempts (ip, fail_count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(ip) DO UPDATE SET
         fail_count = CASE WHEN window_start <= ? THEN 1 ELSE fail_count + 1 END,
         window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END`,
    )
    .bind(key, now(), old, old)
    .run();
  const row = await db.prepare(`SELECT fail_count FROM auth_attempts WHERE ip = ?`).bind(key).first<{ fail_count: number }>();
  return Number(row?.fail_count || 0);
}

export interface AccountContext {
  db: Db;
  request: Request;
  method: string;
  path: string;
  ip: string;
  /** True only for the developer's own computer: the code is then shown on the page. */
  local: boolean;
  /** Sends the code; absent until an email service is connected. */
  sendCode?: (email: string, code: string) => Promise<void>;
  json: (data: unknown, status?: number, headers?: Record<string, string>) => Response;
  sessionCookie: (token: string, maxAge: number, name?: string) => string;
  /** Who is signed in on this device now, if anyone. */
  current: () => Promise<{ studioId: string } | null>;
}

async function startSession(c: AccountContext, role: "owner" | "staff", studioId: string, userId: string | null) {
  const token = hex(32);
  const ttl = role === "owner" ? OWNER_SEC : HELPER_SEC;
  await c.db
    .prepare(`INSERT INTO sessions (token_hash, role, studio_id, expires_at, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(await sha(token), role, studioId, now() + ttl, iso(), userId)
    .run();
  return { "Set-Cookie": c.sessionCookie(token, ttl) };
}

/** A team photographer, in one event for one duty. Long enough for a wedding that starts at dawn and ends after midnight. */
export async function crewSession(c: AccountContext, studioId: string, personId: string) {
  const token = hex(32);
  const ttl = 3 * HELPER_SEC;
  await c.db
    .prepare(`INSERT INTO sessions (token_hash, role, studio_id, expires_at, created_at, person_id) VALUES (?, 'staff', ?, ?, ?, ?)`)
    .bind(await sha(token), studioId, now() + ttl, iso(), personId)
    .run();
  return { "Set-Cookie": c.sessionCookie(token, ttl) };
}

const DEVICE = "phodee_device";
const cookieOf = (c: AccountContext, name: string) => c.request.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})(?:;|$)`))?.[1] || "";

async function deviceOwner(c: AccountContext) {
  const token = cookieOf(c, DEVICE);
  if (!token) return null;
  return c.db
    .prepare(
      `SELECT d.token_hash, u.id, u.email, u.studio_id FROM devices d JOIN users u ON u.id = d.user_id JOIN studios s ON s.id = u.studio_id
       WHERE d.token_hash = ? AND d.expires_at >= ? AND s.suspended_at = ''`,
    )
    .bind(await sha(token), now())
    .first<{ token_hash: string; id: string; email: string; studio_id: string }>();
}
/** The email a signed-out device may come back to without a code. */
export const rememberedEmail = async (c: AccountContext) => (await deviceOwner(c))?.email;

/** Ends the sign-in on this device. An owner who signed in by email may leave the device remembered. */
export async function signOut(c: AccountContext, remember: boolean): Promise<Response> {
  const { db } = c;
  const token = cookieOf(c, "studio189_sess");
  const old = cookieOf(c, DEVICE);
  const session = token
    ? await db
        .prepare(`SELECT user_id FROM sessions WHERE token_hash = ? AND role = 'owner' AND user_id IS NOT NULL AND expires_at >= ?`)
        .bind(await sha(token), now())
        .first<{ user_id: string }>()
    : null;
  if (token) await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(await sha(token)).run();
  if (old) await db.prepare(`DELETE FROM devices WHERE token_hash = ?`).bind(await sha(old)).run();
  const res = c.json({ ok: true }, 200, { "Set-Cookie": c.sessionCookie("", 0) });
  if (remember && session) {
    const device = hex(32);
    await db.prepare(`DELETE FROM devices WHERE expires_at < ?`).bind(now()).run();
    await db.prepare(`INSERT INTO devices (token_hash, user_id, expires_at) VALUES (?, ?, ?)`).bind(await sha(device), session.user_id, now() + OWNER_SEC).run();
    res.headers.append("Set-Cookie", c.sessionCookie(device, OWNER_SEC, DEVICE));
  } else res.headers.append("Set-Cookie", c.sessionCookie("", 0, DEVICE));
  return res;
}

/** Adds the days back to an owner's email sign-in, at most once a day. PINs and helpers keep their short stay. */
export async function keepSignedIn(c: AccountContext): Promise<Record<string, string> | undefined> {
  const token = c.request.headers.get("cookie")?.match(/(?:^|;\s*)studio189_sess=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return undefined;
  const kept = await c.db
    .prepare(`UPDATE sessions SET expires_at = ? WHERE token_hash = ? AND role = 'owner' AND user_id IS NOT NULL AND expires_at >= ? AND expires_at < ?`)
    .bind(now() + OWNER_SEC, await sha(token), now(), now() + OWNER_SEC - 24 * HOUR)
    .run();
  return kept.meta?.changes ? { "Set-Cookie": c.sessionCookie(token, OWNER_SEC) } : undefined;
}

/** Signing in with an email that is new makes its account and its own empty studio. */
async function accountFor(db: Db, email: string): Promise<{ id: string; studio_id: string }> {
  const find = () =>
    db.prepare(`SELECT id, studio_id FROM users WHERE email = ?`).bind(email).first<{ id: string; studio_id: string }>();
  const known = await find();
  if (known) return known;
  const studioId = `stu-${hex(8)}`;
  // The studio comes first: an account must never point at a studio that is not there.
  await db
    .prepare(`INSERT INTO studios (id, name, credit_text, created_at) VALUES (?, '', '', ?)`)
    .bind(studioId, iso())
    .run();
  const made = await db
    .prepare(`INSERT OR IGNORE INTO users (id, email, studio_id, created_at) VALUES (?, ?, ?, ?)`)
    .bind(`usr-${hex(8)}`, email, studioId, iso())
    .run();
  if (!made.meta?.changes) await db.prepare(`DELETE FROM studios WHERE id = ?`).bind(studioId).run();
  return (await find())!;
}

const suspended = async (db: Db, studioId: string) =>
  Boolean((await db.prepare(`SELECT suspended_at FROM studios WHERE id = ?`).bind(studioId).first<{ suspended_at: string }>())?.suspended_at);

/** Sign-in routes, open to everyone. Null when the path is not one of them. */
export async function accountRoutes(c: AccountContext): Promise<Response | null> {
  const { db, json, method, path } = c;
  const body = async () => ((await c.request.json().catch(() => null)) || {}) as Record<string, unknown>;

  if (method === "POST" && path === "/auth/code") {
    const email = cleanEmail((await body()).email);
    if (!email) return json({ error: "ใส่อีเมลให้ถูกต้อง เช่น you@studio.com", code: "BAD_EMAIL" }, 400);
    if (!c.local && !c.sendCode) {
      return json({ error: "ยังเปิดเข้าใช้ด้วยอีเมลไม่ได้ กรุณาลองใหม่ภายหลัง", code: "EMAIL_NOT_READY" }, 503);
    }
    const last = await db.prepare(`SELECT sent_at FROM login_codes WHERE email = ?`).bind(email).first<{ sent_at: number }>();
    const wait = last ? last.sent_at + RESEND_SEC - now() : 0;
    if (wait > 0) return json({ error: `ส่งรหัสไปแล้ว ขอใหม่ได้ใน ${wait} วินาที`, code: "WAIT", wait }, 429);
    if ((await tryCount(db, `code-ip:${c.ip}`, HOUR)) > 20 || (await tryCount(db, `code:${email}`, HOUR)) > 5) {
      return json({ error: "ขอรหัสบ่อยเกินไป กรุณารอสักพักแล้วลองใหม่", code: "TOO_MANY" }, 429);
    }
    await db.prepare(`DELETE FROM login_codes WHERE expires_at < ?`).bind(now() - HOUR).run();
    await db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now()).run();
    const code = sixDigits();
    await db
      .prepare(
        `INSERT INTO login_codes (email, code_hash, tries, sent_at, expires_at) VALUES (?, ?, 0, ?, ?)
         ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, tries = 0, sent_at = excluded.sent_at, expires_at = excluded.expires_at`,
      )
      .bind(email, await sha(`${email}:${code}`), now(), now() + CODE_SEC)
      .run();
    if (c.local) return json({ ok: true, wait: RESEND_SEC, localCode: code });
    try {
      await c.sendCode!(email, code);
    } catch (err) {
      const kind = err instanceof EmailError ? err.kind : "again";
      console.error("[Accounts] email", kind, err instanceof EmailError ? err.message : (err as Error)?.name);
      await db.prepare(`DELETE FROM login_codes WHERE email = ?`).bind(email).run();
      if (kind === "address") return json({ error: "ส่งไปที่อีเมลนี้ไม่ได้ ตรวจตัวสะกดอีกครั้ง", code: "BAD_EMAIL" }, 400);
      if (kind === "later") return json({ error: "ตอนนี้ยังส่งรหัสไม่ได้ กรุณาลองใหม่ภายหลัง", code: "EMAIL_LATER" }, 503);
      return json({ error: "ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง", code: "EMAIL_FAILED" }, 502);
    }
    return json({ ok: true, wait: RESEND_SEC });
  }

  if (method === "POST" && path === "/auth/verify") {
    const b = await body();
    const email = cleanEmail(b.email);
    const code = onlyDigits(b.code);
    const expired = () => json({ error: "รหัสนี้หมดอายุแล้ว ขอรหัสใหม่ได้เลย", code: "CODE_EXPIRED" }, 410);
    // Counting the try before looking at the code keeps parallel guesses within the limit.
    const counted = await db
      .prepare(`UPDATE login_codes SET tries = tries + 1 WHERE email = ? AND expires_at >= ? AND tries < ${CODE_TRIES}`)
      .bind(email, now())
      .run();
    if (!counted.meta?.changes) return expired();
    const used = await db
      .prepare(`DELETE FROM login_codes WHERE email = ? AND code_hash = ?`)
      .bind(email, await sha(`${email}:${code}`))
      .run();
    if (!used.meta?.changes) {
      const row = await db.prepare(`SELECT tries FROM login_codes WHERE email = ?`).bind(email).first<{ tries: number }>();
      const left = CODE_TRIES - Number(row?.tries ?? CODE_TRIES);
      if (left <= 0) return expired();
      return json({ error: `รหัสไม่ถูกต้อง ลองได้อีก ${left} ครั้ง ใช้รหัสจากอีเมลฉบับล่าสุด`, code: "CODE_WRONG", left }, 401);
    }
    const user = await accountFor(db, email);
    if (await suspended(db, user.studio_id)) return json({ error: "บัญชีนี้ถูกระงับ ติดต่อผู้ดูแล Phodee", code: "SUSPENDED" }, 403);
    return json({ ok: true, role: "owner", studioId: user.studio_id }, 200, await startSession(c, "owner", user.studio_id, user.id));
  }

  if (method === "POST" && path === "/auth/resume") {
    const owner = await deviceOwner(c);
    // Good for one return only; signing out again leaves a new one.
    const mine = owner && (await db.prepare(`DELETE FROM devices WHERE token_hash = ?`).bind(owner.token_hash).run());
    if (!owner || !mine?.meta?.changes) return json({ error: "เครื่องนี้ต้องยืนยันอีเมลอีกครั้ง", code: "NOT_REMEMBERED" }, 401);
    const res = json({ ok: true, role: "owner", studioId: owner.studio_id }, 200, await startSession(c, "owner", owner.studio_id, owner.id));
    res.headers.append("Set-Cookie", c.sessionCookie("", 0, DEVICE));
    return res;
  }

  const invited = path.match(/^\/auth\/join\/([a-f0-9]{16})$/);
  if (method === "GET" && invited) {
    const row = await db.prepare(`SELECT name FROM studios WHERE invite_code = ?`).bind(invited[1]).first<{ name: string }>();
    return row ? json({ studio: row.name }) : json({ error: "ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเจ้าของสตูดิโอ" }, 404);
  }

  if (method === "POST" && path === "/auth/join") {
    const b = await body();
    const invite = String(b.invite || "");
    const studio = /^[a-f0-9]{16}$/.test(invite)
      ? await db
          .prepare(`SELECT id, staff_pin FROM studios WHERE invite_code = ?`)
          .bind(invite)
          .first<{ id: string; staff_pin: string }>()
      : null;
    if (!studio) return json({ error: "ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเจ้าของสตูดิโอ" }, 404);
    const mine = `join:${studio.id}:${c.ip}`;
    const tries = await tryCount(db, mine, PIN_WINDOW);
    if (tries > PIN_TRIES || (await tryCount(db, `join:${studio.id}`, HOUR)) > 60) {
      return json({ error: "ใส่ PIN ผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่", code: "TOO_MANY" }, 429);
    }
    const right = studio.staff_pin.length === 6 && (await sha(`pin:${onlyDigits(b.pin)}`)) === (await sha(`pin:${studio.staff_pin}`));
    if (!right) {
      const left = PIN_TRIES - tries;
      return json(
        {
          error: left > 0 ? `PIN ไม่ถูกต้อง ลองได้อีก ${left} ครั้ง ถ้าเจ้าของเพิ่งเปลี่ยน PIN ให้ขอเลขใหม่` : "ใส่ PIN ผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่",
          code: "PIN_WRONG",
          left,
        },
        401,
      );
    }
    if (await suspended(db, studio.id)) return json({ error: "สตูดิโอนี้ถูกระงับ ติดต่อเจ้าของสตูดิโอ", code: "SUSPENDED" }, 403);
    await db.prepare(`DELETE FROM auth_attempts WHERE ip IN (?, ?)`).bind(mine, `join:${studio.id}`).run();
    return json({ ok: true, role: "staff", studioId: studio.id }, 200, await startSession(c, "staff", studio.id, null));
  }
  // A phone that scanned the QR on the computer. It comes in as a helper of that studio.
  if (method === "POST" && path === "/auth/phone") {
    const code = String((await body()).code || "");
    const gone = () => json({ error: "QR นี้ใช้ไปแล้วหรือหมดอายุ กด “แสดง QR” บนคอมอีกครั้ง แล้วสแกนใหม่", code: "LINK_GONE" }, 410);
    if ((await tryCount(db, `phone:${c.ip}`, PIN_WINDOW)) > 30) {
      return json({ error: "ลองหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่", code: "TOO_MANY" }, 429);
    }
    if (!/^[a-f0-9]{32}$/.test(code)) return gone();
    const hash = await sha(`phone:${code}`);
    const link = await db
      .prepare(`SELECT studio_id, event_id FROM phone_links WHERE code_hash = ? AND used = 0 AND expires_at >= ?`)
      .bind(hash, now())
      .first<{ studio_id: string; event_id: string }>();
    if (!link) return gone();
    const here = await c.current();
    // Someone signed in to another studio must not be moved out of it by a scan.
    if (here && here.studioId !== link.studio_id) {
      return json({ error: "เครื่องนี้เข้าอยู่อีกสตูดิโอ ออกจากระบบก่อน แล้วสแกนใหม่", code: "OTHER_STUDIO" }, 409);
    }
    // Only one phone gets through, even when two scan at the same moment.
    const mine = await db
      .prepare(`UPDATE phone_links SET used = 1 WHERE code_hash = ? AND used = 0 AND expires_at >= ?`)
      .bind(hash, now())
      .run();
    if (!mine.meta?.changes) return gone();
    const done = { ok: true, studioId: link.studio_id, eventId: link.event_id };
    // Already in this studio: an owner stays an owner.
    return here ? json(done) : json(done, 200, await startSession(c, "staff", link.studio_id, null));
  }
  return null;
}

/** The QR that signs one phone in: made by someone already in the studio, for one event, for a few minutes. */
export async function phoneRoutes(
  c: AccountContext,
  studioId: string,
  ownsEvent: (eventId: string) => Promise<boolean>,
): Promise<Response | null> {
  const { db, json, path } = c;
  if (c.method !== "POST") return null;
  const b = ((await c.request.json().catch(() => null)) || {}) as Record<string, unknown>;
  if (path === "/phone-link/check") {
    const row = await db
      .prepare(`SELECT used, expires_at FROM phone_links WHERE code_hash = ? AND studio_id = ?`)
      .bind(await sha(`phone:${String(b.code || "")}`), studioId)
      .first<{ used: number; expires_at: number }>();
    return json({ used: Boolean(row?.used), open: Boolean(row && !row.used && row.expires_at >= now()) });
  }
  const eventId = String(b.eventId || "");
  if (!(await ownsEvent(eventId))) return json({ error: "ไม่พบงานนี้" }, 404);
  if ((await tryCount(db, `phone-link:${studioId}`, HOUR)) > 60) {
    return json({ error: "สร้าง QR บ่อยเกินไป กรุณารอสักพักแล้วลองใหม่", code: "TOO_MANY" }, 429);
  }
  await db.prepare(`DELETE FROM phone_links WHERE expires_at < ?`).bind(now() - HOUR).run();
  const code = hex(16);
  await db
    .prepare(`INSERT INTO phone_links (code_hash, studio_id, event_id, used, expires_at) VALUES (?, ?, ?, 0, ?)`)
    .bind(await sha(`phone:${code}`), studioId, eventId, now() + PHONE_SEC)
    .run();
  return json({ code, seconds: PHONE_SEC }, 201);
}

/** The owner's invite link and helper PIN, made the first time they are asked for. */
export async function teamRoutes(c: AccountContext, studioId: string): Promise<Response | null> {
  const { db, json, method, path } = c;
  if (method === "POST" && path === "/team/pin") {
    await db.prepare(`UPDATE studios SET staff_pin = ? WHERE id = ?`).bind(sixDigits(), studioId).run();
    // A new PIN is how an owner removes a helper, so those already in must enter it too.
    await db.prepare(`DELETE FROM sessions WHERE studio_id = ? AND role = 'staff'`).bind(studioId).run();
    await db.prepare(`DELETE FROM phone_links WHERE studio_id = ?`).bind(studioId).run();
  } else if (!(method === "GET" && path === "/team")) return null;
  await db.prepare(`UPDATE studios SET invite_code = ? WHERE id = ? AND invite_code = ''`).bind(hex(8), studioId).run();
  await db.prepare(`UPDATE studios SET staff_pin = ? WHERE id = ? AND staff_pin = ''`).bind(sixDigits(), studioId).run();
  const row = await db
    .prepare(`SELECT name, invite_code, staff_pin FROM studios WHERE id = ?`)
    .bind(studioId)
    .first<{ name: string; invite_code: string; staff_pin: string }>();
  if (!row) return json({ error: "ไม่พบสตูดิโอ" }, 404);
  return json({ studio: row.name, invite: row.invite_code, pin: row.staff_pin });
}
