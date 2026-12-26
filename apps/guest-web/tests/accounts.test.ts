import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../functions/api/[[path]].ts";
import { createCloud, JPEG, localCloud, photoForm, stripForm, withResend } from "./cloud-env.ts";

const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

test("a new email gets its own studio, names it once, and comes back to it", async () => {
  const c = localCloud();
  const mint = await c.signIn("Mint@Studio.com ");
  assert.equal((await mint("GET", "/auth/me")).data.needsSetup, true);
  const set = await mint("POST", "/setup", { studioName: "Mint Studio", eventName: "Mint & Ton", kind: "wedding" });
  assert.equal(set.status, 201);
  assert.equal(set.data.event.studioCredit, "Mint Studio");
  assert.equal(set.data.event.plan, "first");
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

const live = (c: ReturnType<typeof localCloud>, path: string, body?: unknown) =>
  c.call(body ? "POST" : "GET", path, body, "", "1.1.1.1", "www.phodee.com");

test("with a mail key the live site emails the code, never shows it, and the code signs in", async () => {
  const c = localCloud();
  c.env.RESEND_API_KEY = "re_test";
  await withResend([[200]], async (sent) => {
    assert.equal((await live(c, "/health")).data.emailLogin, true);
    const res = await live(c, "/auth/code", { email: "A@x.co" });
    assert.deepEqual(res.data, { ok: true, wait: 60 });
    assert.equal(sent.length, 1);
    const [mail] = sent;
    assert.deepEqual([mail.url, mail.from, mail.to], ["https://api.resend.com/emails", "Phodee <login@phodee.com>", ["a@x.co"]]);
    assert.equal(mail.headers.Authorization, "Bearer re_test");
    const code = mail.subject.match(/^\d{6}/)[0];
    assert.ok(mail.text.includes(code) && mail.html.includes(code));
    assert.equal((await live(c, "/auth/verify", { email: "a@x.co", code })).data.role, "owner");
    // A key on the developer's computer sends for real there too, so the code is not on the page.
    assert.equal((await c.call("POST", "/auth/code", { email: "b@x.co" })).data.localCode, undefined);
    assert.equal(sent.length, 2);
  });
});

test("a brief mail failure is retried once without sending twice", async () => {
  for (const first of ["down", [500], [429, "rate_limit_exceeded"]] as const) {
    const c = localCloud();
    c.env.RESEND_API_KEY = "re_test";
    await withResend([first as any, [200]], async (sent) => {
      assert.equal((await live(c, "/auth/code", { email: "a@x.co" })).status, 200);
      assert.equal(sent.length, 2);
      assert.equal(sent[0].headers["Idempotency-Key"], sent[1].headers["Idempotency-Key"]);
      assert.equal(sent[0].subject, sent[1].subject);
    });
  }
});

test("when mail cannot be sent the person is told why, may ask again, and no address or code is logged", async () => {
  const cases: Array<[[number, string?] | "down", number, string, number]> = [
    ["down", 502, "EMAIL_FAILED", 2],
    [[503, "service_unavailable"], 502, "EMAIL_FAILED", 2],
    [[422, "validation_error"], 400, "BAD_EMAIL", 1],
    [[429, "daily_quota_exceeded"], 503, "EMAIL_LATER", 1],
    [[401, "validation_error"], 503, "EMAIL_LATER", 1],
    [[403, "validation_error"], 503, "EMAIL_LATER", 1],
  ];
  for (const [answer, status, code, tries] of cases) {
    const c = localCloud();
    c.env.RESEND_API_KEY = "re_test";
    let digits = "";
    const logged = await withResend([answer], async (sent) => {
      const res = await live(c, "/auth/code", { email: "a@x.co" });
      assert.deepEqual([res.status, res.data.code, sent.length], [status, code, tries], String(answer));
      digits = sent[0].subject.slice(0, 6);
      assert.equal(JSON.stringify(res.data).includes(digits), false);
      assert.notEqual((await live(c, "/auth/code", { email: "a@x.co" })).status, 429, "no wait after a failure");
    });
    assert.ok(logged.length > 0);
    for (const secret of ["a@x.co", digits, "re_test"]) assert.equal(logged.includes(secret), false, secret);
  }
});

test("the name on cards may be left out, and setting up twice still makes one event", async () => {
  const c = localCloud();
  const me = await c.signIn("friend@example.com");
  const set = await me("POST", "/setup", { studioName: " ", eventName: "วันเกิดมิ้นท์", kind: "party" });
  assert.equal(set.status, 201);
  assert.equal(set.data.event.studioCredit, "", "no other studio's name on the card");
  const seen = (await me("GET", "/auth/me")).data;
  assert.deepEqual([seen.needsSetup, seen.studioName], [false, ""]);
  assert.equal((await me("POST", "/setup", { eventName: "again" })).status, 409);
  assert.equal((await me("POST", "/events", { name: "ทริป" })).data.event.studioCredit, "");
});

test("signing up asks nothing: the first event has no name on cards or guest pages, and its days start at the first photo", async () => {
  const c = localCloud();
  const me = await c.signIn("new@example.com");
  const set = await me("POST", "/setup", {});
  assert.equal(set.status, 201);
  const { event } = set.data;
  assert.deepEqual([event.name, event.title, event.subtitle, event.footerText, event.studioCredit, event.kind, event.templateId], ["งานแรกของฉัน", "", "", "", "", "other", "arch-strip"]);
  assert.equal(event.expiresAt, null, "an event not used yet is not deleted");
  const now = async () => (await me("GET", "/events")).data.events[0];

  const card = (await me("POST", `/events/${event.id}/strips`, stripForm())).data;
  const title = async () => (await c.call("GET", `/public/photo/${card.uuid}`)).data.title;
  assert.equal(await title(), "รูปของคุณ");

  await me("POST", `/events/${event.id}/photos`, photoForm(""));
  const first = (await now()).expiresAt;
  const days = (Date.parse(first) - Date.now()) / 864e5;
  assert.ok(days > 6.9 && days <= 7, String(days));
  await me("POST", `/events/${event.id}/photos`, photoForm(""));
  assert.equal((await now()).expiresAt, first, "later photos do not move it");

  // A date alone keeps it unnamed, and moves the deletion day.
  await me("PATCH", `/events/${event.id}`, { name: event.name, title: "", dateText: "14 กุมภาพันธ์ 2028" });
  assert.equal((await now()).title, "");
  assert.ok((await now()).expiresAt > first);
  await me("PATCH", `/events/${event.id}`, { name: "วันเกิดมะลิ", title: "วันเกิดมะลิ" });
  assert.equal(await title(), "วันเกิดมะลิ");
});

test("what was tried on the home page becomes the first event", async () => {
  const c = localCloud();
  const me = await c.signIn("tried@example.com");
  const { event } = (await me("POST", "/setup", { eventName: "HBD ข้าวหอม", kind: "party", templateId: "pop-strip" })).data;
  assert.deepEqual([event.title, event.kind, event.templateId, event.footerText], ["HBD ข้าวหอม", "party", "pop-strip", "ขอบคุณที่มาร่วมงาน"]);
});

test("an owner who keeps coming back is not asked again; helpers and PINs keep their short stay", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  const DAY = 86400;
  const later = (sec: number) => c.sqlite.prepare(`UPDATE sessions SET expires_at = expires_at - ?`).run(sec);
  const ends = () => c.sqlite.prepare(`SELECT expires_at FROM sessions WHERE role = 'owner'`).get().expires_at as number;
  const first = ends();
  await mint("GET", "/auth/me");
  assert.equal(ends(), first, "not written again on the same day");
  for (let i = 0; i < 3; i++) {
    later(60 * DAY);
    assert.equal((await mint("GET", "/auth/me")).data.authenticated, true, `visit ${i + 1}`);
  }
  later(91 * DAY);
  assert.equal((await mint("GET", "/auth/me")).data.authenticated, false, "ninety days without a visit");
});

test("signing out everywhere ends every device of that owner and nobody else's", async () => {
  const c = localCloud();
  const phone = await c.signUp("mint@x.co");
  c.age(120);
  const laptop = await c.signIn("mint@x.co");
  const other = await c.signUp("other@x.co");
  assert.equal((await laptop("POST", "/auth/logout-all")).status, 200);
  assert.equal((await phone("GET", "/events")).status, 401);
  assert.equal((await laptop("GET", "/events")).status, 401);
  assert.equal((await other("GET", "/events")).status, 200);
});

test("another website cannot make a visitor's browser change anything", async () => {
  const c = localCloud();
  const send = (from?: string) =>
    onRequest({
      env: c.env,
      params: { path: ["auth", "code"] },
      request: new Request("http://localhost/api/auth/code", { method: "POST", headers: from ? { "sec-fetch-site": from } : {}, body: JSON.stringify({ email: "a@x.co" }) }),
    } as any);
  assert.equal((await send("cross-site")).status, 403);
  assert.equal((await send("same-site")).status, 403);
  const ok = await send("same-origin");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
});

test("album addresses are too long to guess, and trials cannot fill the storage", async () => {
  const c = localCloud();
  const mint = await c.signUp("mint@x.co");
  assert.match(mint.event.id, /^evt-[a-f0-9]{24}$/);
  const add = c.sqlite.prepare(`INSERT INTO strips (id, uuid, event_id, template_id, folder, strip_r2_key, meta_r2_key, strip_bytes, filter, created_at) VALUES (?, ?, ?, 'x', '', 'k', 'm', 1, 'original', '2026-01-01')`);
  for (let i = 0; i < 600; i++) add.run(`str-${i}`, `u-${i}`, mint.event.id);
  const full = await mint("POST", `/events/${mint.event.id}/strips`, stripForm({ uuid: "abcd1234-ef56", templateId: "arch-strip" }));
  assert.deepEqual([full.status, full.data.code], [402, "TRIAL_LIMIT"]);
  const made: number[] = [];
  for (let i = 0; i < 31; i++) made.push((await mint("POST", "/events", { name: `งาน ${i}` })).status);
  assert.deepEqual([made[29], made[30]], [201, 429]);
});

test("a device its owner asked to remember comes back without a code, once, and only that device", async () => {
  const c = localCloud();
  const { localCode } = (await c.call("POST", "/auth/code", { email: "mint@x.co" })).data;
  const inside = (await c.call("POST", "/auth/verify", { email: "mint@x.co", code: localCode })).cookie;
  const raw = (path: string, cookie: string, body?: unknown) =>
    onRequest({
      env: c.env,
      params: { path: path.slice(1).split("/") },
      request: new Request(`http://localhost/api${path}`, { method: "POST", headers: { cookie }, body: body ? JSON.stringify(body) : undefined }),
    } as any);
  const cookies = (res: Response) => res.headers.getSetCookie().map((x) => x.split(";")[0]);
  const deviceOf = (res: Response) => cookies(res).find((x) => /^phodee_device=[a-f0-9]{64}$/.test(x)) || "";

  const out = await raw("/auth/logout", inside, { remember: true });
  const device = deviceOf(out);
  assert.ok(device);
  assert.match(out.headers.getSetCookie().find((x) => x.startsWith(device))!, /HttpOnly; SameSite=Lax; Max-Age=7776000/);
  assert.equal((await c.call("GET", "/events", undefined, inside)).status, 401, "signed out");
  assert.equal((await c.call("GET", "/events", undefined, device)).status, 401, "remembered is not signed in");
  assert.equal((await c.call("GET", "/auth/me", undefined, device)).data.remembered, "mint@x.co");
  assert.equal((await c.call("GET", "/auth/me")).data.remembered, undefined);

  const both = await Promise.all([raw("/auth/resume", device), raw("/auth/resume", device)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 401]);
  const back = cookies(both.find((r) => r.status === 200)!).find((x) => x.startsWith("studio189_sess="))!;
  assert.equal((await c.call("GET", "/auth/me", undefined, back)).data.role, "owner");

  // Forgetting, signing out everywhere and a suspension all end it.
  assert.equal(deviceOf(await raw("/auth/logout", back, { remember: false })), "");
  c.age(120);
  const again = async () => {
    c.age(120);
    const code = (await c.call("POST", "/auth/code", { email: "mint@x.co" })).data.localCode;
    return (await c.call("POST", "/auth/verify", { email: "mint@x.co", code })).cookie;
  };
  const left = deviceOf(await raw("/auth/logout", await again(), { remember: true }));
  await raw("/auth/logout-all", await again());
  assert.equal((await raw("/auth/resume", left)).status, 401);
  const held = deviceOf(await raw("/auth/logout", await again(), { remember: true }));
  c.sqlite.prepare(`UPDATE studios SET suspended_at = 'x' WHERE id = (SELECT studio_id FROM users)`).run();
  assert.equal((await raw("/auth/resume", held)).status, 401);

  // A helper, who has no email of their own, is never remembered.
  const pin = await createCloud().login("staff-pin");
  assert.equal((await pin("POST", "/auth/logout", { remember: true })).status, 200);
});
