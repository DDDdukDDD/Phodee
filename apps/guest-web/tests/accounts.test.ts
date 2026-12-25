import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../functions/api/[[path]].ts";
import { createCloud, JPEG, photoForm, stripForm } from "./cloud-env.ts";

/** The same API as a developer's own computer sees it, where the code comes back in the answer. */
function localCloud(opts: Parameters<typeof createCloud>[0] = {}) {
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
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

test("a new email gets its own studio, names it once, and comes back to it", async () => {
  const c = localCloud();
  const mint = await c.signIn("Mint@Studio.com ");
  assert.equal((await mint("GET", "/auth/me")).data.needsSetup, true);
  assert.equal((await mint("POST", "/setup", { studioName: " ", eventName: "x" })).status, 400);
  assert.equal((await mint("POST", "/setup", { studioName: "Mint", eventName: " " })).status, 400);
  const set = await mint("POST", "/setup", { studioName: "Mint Studio", eventName: "Mint & Ton", kind: "wedding" });
  assert.equal(set.status, 201);
  assert.equal(set.data.event.studioCredit, "Mint Studio");
  assert.equal(set.data.event.plan, "trial");
  assert.equal((await mint("POST", "/setup", { studioName: "Again", eventName: "Twice" })).status, 409);
  assert.equal((await mint("GET", "/events")).data.events.length, 1);

  c.age(120);
  const later = await c.signIn("mint@studio.com");
  assert.equal(later.studioId, mint.studioId);
  const me = (await later("GET", "/auth/me")).data;
  assert.deepEqual([me.needsSetup, me.studioName, me.role], [false, "Mint Studio", "owner"]);
});

test("a code works once, for its own email, for ten minutes and five tries", async () => {
  const c = localCloud();
  const send = async (email: string) => (await c.call("POST", "/auth/code", { email })).data.localCode as string;
  const verify = (email: string, code: string) => c.call("POST", "/auth/verify", { email, code });

  const a = await send("a@x.co");
  assert.equal((await verify("b@x.co", a)).status, 410);
  assert.equal((await verify("a@x.co", a)).status, 200);
  assert.equal((await verify("a@x.co", a)).status, 410, "already used");

  const old = await send("old@x.co");
  c.age(601);
  assert.equal((await verify("old@x.co", old)).status, 410);

  const g = await send("g@x.co");
  const guesses = await Promise.all(Array.from({ length: 8 }, () => verify("g@x.co", wrong(g))));
  assert.equal(guesses.filter((r) => r.status === 401).length <= 4, true);
  assert.equal((await verify("g@x.co", g)).status, 410, "the right code is no use after five tries");
  assert.equal(c.sqlite.prepare(`SELECT COUNT(*) AS n FROM users`).get().n, 1);
});

test("codes are stored hashed, limited per email, and bad addresses are refused", async () => {
  const c = localCloud();
  for (const email of ["", "nope", "a@b", "a b@x.co", "a@x.co,b@x.co"]) {
    assert.equal((await c.call("POST", "/auth/code", { email })).status, 400, email);
  }
  const first = (await c.call("POST", "/auth/code", { email: "a@x.co" })).data.localCode;
  assert.equal(JSON.stringify(c.sqlite.prepare(`SELECT * FROM login_codes`).all()).includes(first), false);
  assert.equal((await c.call("POST", "/auth/code", { email: "a@x.co" })).status, 429, "too soon");
  const seen: number[] = [];
  for (let i = 0; i < 6; i++) {
    c.age(61);
    seen.push((await c.call("POST", "/auth/code", { email: "a@x.co" })).status);
  }
  assert.deepEqual(seen, [200, 200, 200, 200, 429, 429]);
});

test("the live site never shows a code, even with the developer setting on", async () => {
  const c = localCloud();
  const res = await c.call("POST", "/auth/code", { email: "a@x.co" }, "", "1.1.1.1", "www.phodee.com");
  assert.equal(res.status, 503);
  assert.equal(res.data.localCode, undefined);
  assert.equal((await c.call("GET", "/health", undefined, "", "1.1.1.1", "www.phodee.com")).data.emailLogin, false);
  assert.equal((await c.call("GET", "/local-files/albums/x.json", undefined, "", "1.1.1.1", "www.phodee.com")).status, 401);
  c.env.LOCAL_DEV = undefined;
  assert.equal((await c.call("POST", "/auth/code", { email: "a@x.co" })).status, 503);
});

test("a helper needs both the link and the PIN, and a new PIN sends helpers out", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  const team = (await mint("GET", "/team")).data;
  assert.match(team.pin, /^\d{6}$/);
  assert.deepEqual((await mint("GET", "/team")).data, team, "stays the same until changed");
  assert.deepEqual((await c.call("GET", `/auth/join/${team.invite}`)).data, { studio: "Mint Studio" });
  assert.equal((await c.call("GET", "/auth/join/0000000000000000")).status, 404);
  assert.equal((await c.call("POST", "/auth/join", { invite: "", pin: team.pin })).status, 404);

  const joined = await c.call("POST", "/auth/join", { invite: team.invite, pin: team.pin });
  assert.equal(joined.data.role, "staff");
  const helper = (m: string, p: string, b?: unknown) => c.call(m, p, b, joined.cookie);
  assert.equal((await helper("GET", "/events")).data.events[0].id, mint.event.id);
  assert.equal((await helper("POST", `/events/${mint.event.id}/photos`, photoForm(""))).status, 201);
  for (const [m, p] of [["GET", "/team"], ["POST", "/team/pin"], ["POST", "/events"], ["POST", "/setup"], ["DELETE", `/events/${mint.event.id}`], ["GET", "/admin/stats"]]) {
    assert.equal((await helper(m, p, m === "POST" ? { name: "x", studioName: "x", eventName: "x" } : undefined)).status, 403, `${m} ${p}`);
  }

  await mint("POST", "/team/pin");
  assert.equal((await helper("GET", "/events")).status, 401);
  assert.equal((await mint("GET", "/events")).status, 200, "the owner stays in");
});

test("guessing the PIN is stopped after five tries, for that device only", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  const { invite, pin } = (await mint("GET", "/team")).data;
  const join = (p: string, ip: string) => c.call("POST", "/auth/join", { invite, pin: p }, "", ip);
  const left: number[] = [];
  for (let i = 0; i < 5; i++) left.push((await join(wrong(pin), "9.9.9.9")).data.left);
  assert.deepEqual(left, [4, 3, 2, 1, 0]);
  assert.equal((await join(pin, "9.9.9.9")).status, 429);
  assert.equal((await join(pin, "8.8.8.8")).status, 200);
});

test("two studios cannot reach each other's photos, team, demo or settings", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  const ton = await c.signUp("ton@x.co", "Ton Studio");
  const { photo } = (await mint("POST", `/events/${mint.event.id}/photos`, photoForm(""))).data;
  const file = photo.url.replace("/api", "");
  assert.equal((await mint("GET", file)).status, 200);
  assert.equal((await ton("GET", file)).status, 404);
  assert.equal((await ton("GET", `/events/${mint.event.id}/photos`)).status, 404);
  assert.equal((await ton("DELETE", `/events/${mint.event.id}`)).status, 404);
  assert.notEqual((await ton("GET", "/team")).data.invite, (await mint("GET", "/team")).data.invite);

  const demoA = (await mint("POST", "/admin/seed-demo")).data.eventId;
  const demoB = (await ton("POST", "/admin/seed-demo")).data.eventId;
  assert.notEqual(demoA, demoB);
  for (const as of [mint, ton]) {
    const demo = (await as("GET", "/events")).data.events.find((e: any) => e.id.startsWith("evt-demo"));
    assert.deepEqual([demo.photoCount, demo.plan], [30, "trial"]);
  }
  await ton("PATCH", "/admin/studio", { name: "Ton 2" });
  assert.equal((await mint("GET", "/admin/studio")).data.name, "Mint Studio");
});

test("site-wide tools and the print laptop stay with the main studio", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  assert.equal((await mint("GET", "/admin/studios")).status, 404);
  assert.equal((await mint("POST", "/admin/studios", { name: "x", domainSlug: "x" })).status, 404);
  assert.equal((await mint("POST", "/admin/move-private")).status, 404);
  assert.deepEqual((await mint("GET", "/bridge/status")).data, { online: false, state: null });
  assert.equal((await mint("GET", "/bridge/queue")).status, 403);
  assert.equal((await mint("POST", "/bridge/heartbeat", {})).status, 403);

  assert.equal((await mint("POST", `/events/${mint.event.id}/strips`, stripForm({ printNow: "true" }))).status, 201);
  assert.deepEqual((await c.bridge("GET", "/bridge/queue")).data.jobs, [], "never comes out of another studio's printer");
  const fd = new FormData();
  fd.append("eventId", mint.event.id);
  fd.append("file", new File([JPEG], "a.jpg", { type: "image/jpeg" }));
  assert.equal((await c.bridge("POST", "/bridge/photos", fd)).status, 404);
});

test("the sample card opens for its QR but is in no album, list or count", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  const id = mint.event.id;
  const card = await mint("POST", `/events/${id}/strips`, stripForm({ sample: "1", printNow: "true" }));
  assert.equal(card.status, 201);
  assert.equal((await c.call("GET", `/public/photo/${card.data.uuid}`)).data.title, "Mint & Ton");
  const list = (await mint("GET", `/events/${id}/strips`)).data;
  assert.deepEqual([list.total, list.opened, list.strips.length], [0, 0, 0]);
  const event = (await mint("GET", "/events")).data.events[0];
  assert.deepEqual([event.stripCount, event.scannedCount, event.cardUrl, event.photoCount], [0, 0, null, 0]);
  assert.deepEqual(JSON.parse(String(c.open.files.get(`albums/${id}.json`)!.bytes)).items, []);
  assert.deepEqual((await mint("GET", "/print-queue")).data.jobs, []);

  await mint("DELETE", `/events/${id}`);
  assert.equal([...c.open.files.keys()].some((k) => k.includes(card.data.uuid)), false, "its files go with the event");
});

test("a database made before accounts existed gets them by itself", async () => {
  const c = localCloud({ oldSchema: true });
  c.sqlite.exec(`DROP TABLE users; DROP TABLE login_codes`);
  const mint = await c.signUp("mint@x.co");
  assert.equal((await mint("GET", "/team")).status, 200);
});
