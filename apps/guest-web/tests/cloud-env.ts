// In-memory stand-ins for Cloudflare D1 and R2, so the real API code runs without a Cloudflare account.
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { onRequest } from "../functions/api/[[path]].ts";

export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(60).fill(1)]);

export class MemoryBucket {
  files = new Map<string, { bytes: Buffer; meta?: any }>();
  async get(key: string) {
    const f = this.files.get(key);
    if (!f) return null;
    return {
      body: new Blob([new Uint8Array(f.bytes)]).stream() as ReadableStream,
      httpMetadata: f.meta,
      size: f.bytes.length,
      arrayBuffer: async () => new Uint8Array(f.bytes).buffer as ArrayBuffer,
    };
  }
  async head(key: string) {
    return this.files.has(key) ? {} : null;
  }
  async put(key: string, value: any, opts?: any) {
    const bytes = typeof value === "string" ? Buffer.from(value) : Buffer.from(new Uint8Array(value));
    this.files.set(key, { bytes, meta: opts?.httpMetadata });
  }
  async delete(keys: string | string[]) {
    for (const k of [keys].flat()) this.files.delete(k);
  }
}

/** The schema as it was before Phodee added columns, to check that old databases are brought up to date. */
function beforePhodee(sql: string) {
  return sql
    .replace(/CREATE TABLE IF NOT EXISTS plan_requests [\s\S]*?idx_plan_requests_waiting[^;]*;/, "")
    .replace(/CREATE TABLE IF NOT EXISTS (phone_links|devices|event_invites|event_people|studio_luts|photo_faces|face_outs) [\s\S]*?;/g, "")
    .replace(/CREATE (UNIQUE )?INDEX IF NOT EXISTS idx_(event_invites|event_people|studio_luts|photo_faces|face_outs)[^;]*;/g, "")
    .split("\n")
    .filter((l) => !/^\s*(booking_url|plan|event_kind|card_style|scan_count|card_count|invite_code|staff_pin|user_id|suspended_at|first_event_id|first_moves|photographer|phone|line_id|contact_on|mark_key|links|kind_name|duties|roam_auto|delivered_at|cover_text|practice|album_at|album_due|duty|person_id|taken_at|released|looks|raw_key|edit_json|faces|faces_until) |^\s*--/.test(l))
    .join("\n")
    .replace(/,(\s*\n\);)/g, "$1");
}

export function createCloud(opts: { privateBucket?: boolean; oldSchema?: boolean } = {}) {
  const sqlite = new Database(":memory:");
  const schema = fs.readFileSync(fileURLToPath(new URL("../schema.sql", import.meta.url)), "utf8");
  sqlite.exec(opts.oldSchema ? beforePhodee(schema) : schema);
  const statement = (sql: string, args: any[] = []): any => ({
    bind: (...next: any[]) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: sqlite.prepare(sql).run(...args).changes } }),
  });
  const open = new MemoryBucket();
  const secret = opts.privateBucket === false ? undefined : new MemoryBucket();
  const env: any = {
    DB: { prepare: (sql: string) => statement(sql) },
    R2: open,
    R2_PRIVATE: secret,
    OWNER_PIN: "owner-pin",
    STAFF_PIN: "staff-pin",
    BRIDGE_KEY: "bridge-key-for-tests",
    R2_PUBLIC_URL: "https://files.test",
  };

  async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const isForm = body instanceof FormData;
    const url = new URL(`https://site.test/api${path}`);
    const res = await onRequest({
      request: new Request(url, {
        method,
        headers: body && !isForm ? { "content-type": "application/json", ...headers } : headers,
        body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
      }),
      env,
      params: { path: url.pathname.slice("/api/".length).split("/") },
    });
    const text = await res.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data, cookie: res.headers.get("set-cookie") || "" };
  }

  async function login(pin: string) {
    const cookie = (await call("POST", "/auth/login", { pin })).cookie.split(";")[0];
    return (method: string, path: string, body?: unknown) => call(method, path, body, { cookie });
  }

  const bridge = (method: string, path: string, body?: unknown) =>
    call(method, path, body, { "x-bridge-key": env.BRIDGE_KEY });

  return { sqlite, open, secret, env, call, login, bridge };
}

export function photoForm(folder = "Backdrop") {
  const fd = new FormData();
  fd.append("file", new File([JPEG], "a.jpg", { type: "image/jpeg" }));
  fd.append("thumb", new File([JPEG], "t.jpg", { type: "image/jpeg" }));
  fd.append("folder", folder);
  return fd;
}

export function stripForm(extra: Record<string, string> = {}, bytes = JPEG) {
  const fd = new FormData();
  fd.append("strip", new File([bytes], "s.jpg", { type: "image/jpeg" }));
  fd.append("print", new File([bytes], "p.jpg", { type: "image/jpeg" }));
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}

/** The same API as a developer's own computer sees it, where the code comes back in the answer. */
export function localCloud(opts: Parameters<typeof createCloud>[0] = {}) {
  const cloud = createCloud(opts);
  cloud.env.LOCAL_DEV = "1";
  const call = async (method: string, path: string, body?: unknown, cookie = "", ip = "1.1.1.1", host = "localhost:5174") => {
    const url = new URL(`http://${host}/api${path}`);
    const form = body instanceof FormData;
    const res = await onRequest({
      request: new Request(url, {
        method,
        headers: { cookie, "cf-connecting-ip": ip, ...(body && !form ? { "content-type": "application/json" } : {}) },
        body: body ? (form ? (body as FormData) : JSON.stringify(body)) : undefined,
      }),
      env: cloud.env,
      params: { path: url.pathname.slice("/api/".length).split("/") },
    });
    const text = await res.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: res.status, data, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
  };
  const signIn = async (email: string) => {
    const { localCode } = (await call("POST", "/auth/code", { email })).data;
    const res = await call("POST", "/auth/verify", { email, code: localCode });
    assert.equal(res.status, 200);
    const as = (method: string, path: string, body?: unknown) => call(method, path, body, res.cookie);
    return Object.assign(as, { studioId: res.data.studioId as string });
  };
  const signUp = async (email: string, studioName = "Mint Studio") => {
    const as = await signIn(email);
    const made = await as("POST", "/setup", { studioName, eventName: "Mint & Ton", dateText: "14 กุมภาพันธ์ 2027", kind: "party" });
    assert.equal(made.status, 201);
    return Object.assign(as, { event: made.data.event });
  };
  const age = (sec: number) => cloud.sqlite.prepare(`UPDATE login_codes SET sent_at = sent_at - ?, expires_at = expires_at - ?`).run(sec, sec);
  return { ...cloud, call, signIn, signUp, age };
}

/** Stands in for Resend: answers from the list in turn, and keeps what was sent. */
export async function withResend(answers: Array<[number, string?] | "down">, job: (sent: any[]) => Promise<void>) {
  const real = globalThis.fetch;
  const log = console.error;
  const sent: any[] = [];
  const logged: string[] = [];
  console.error = (...a) => void logged.push(a.join(" "));
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const answer = answers[Math.min(sent.length, answers.length - 1)];
    sent.push({ url, headers: init.headers, ...JSON.parse(String(init.body)) });
    if (answer === "down") throw new TypeError("network");
    const [status, name] = answer;
    return new Response(JSON.stringify(status === 200 ? { id: "1" } : { name, message: "about a@x.co" }), { status });
  }) as typeof fetch;
  try {
    await job(sent);
  } finally {
    globalThis.fetch = real;
    console.error = log;
  }
  return logged.join("\n");
}
