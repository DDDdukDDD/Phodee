import assert from "node:assert/strict";
import { test } from "node:test";
import { localCloud, photoForm, stripForm } from "./cloud-env.ts";

const DAY = 864e5;
const dayText = (days: number) => new Date(Date.now() + 7 * 36e5 + days * DAY).toISOString().slice(0, 10);

async function site() {
  const c = localCloud();
  c.env.ADMIN_EMAIL = "boss@phodee.test";
  const boss = await c.signUp("boss@phodee.test", "Phodee");
  const mint = await c.signUp("mint@x.co");
  const find = async (id: string, as = mint) => (await as("GET", "/events")).data.events.find((e: any) => e.id === id);
  const fill = (eventId: string, n: number, mark = "x") => {
    const add = c.sqlite.prepare(`INSERT INTO source_photos (id, event_id, r2_key, thumb_key, created_at) VALUES (?, ?, 'k', 't', '2026-01-01')`);
    for (let i = 0; i < n; i++) add.run(`ph-${mark}${i}`, eventId);
  };
  const member = async (email: string) => (await boss("GET", `/manage/members?q=${email}`)).data.members[0];
  return { ...c, boss, mint, find, fill, member };
}

test("the first event is free for real, and later ones start on trial", async () => {
  const { mint, find } = await site();
  assert.equal(mint.event.plan, "first");
  assert.deepEqual((await find(mint.event.id)).photoLimit, { base: 300, most: 300 });
  const second = (await mint("POST", "/events", { name: "Second" })).data.event;
  assert.equal(second.plan, "trial");
  assert.deepEqual((await find(second.id)).photoLimit, { base: 50, most: 50 });
});

test("deleting the first event does not bring a second free one, but an unused right can be moved once", async () => {
  const { mint, find } = await site();
  assert.equal((await mint("DELETE", `/events/${mint.event.id}`)).status, 200);
  const real = (await mint("POST", "/events", { name: "Real" })).data.event;
  assert.equal(real.plan, "trial");
  assert.equal((await mint("GET", "/events")).data.free, "move");
  assert.equal((await mint("POST", `/events/${real.id}/first`)).status, 200);
  assert.equal((await find(real.id)).plan, "first");
  const third = (await mint("POST", "/events", { name: "Third" })).data.event;
  assert.equal((await mint("GET", "/events")).data.free, "");
  assert.equal((await mint("POST", `/events/${third.id}/first`)).status, 409);
});

test("moving the free event puts the old one back on trial, and a used one stays", async () => {
  const { mint, find, fill, signUp } = await site();
  const real = (await mint("POST", "/events", { name: "Real" })).data.event;
  const both = await Promise.all([mint("POST", `/events/${real.id}/first`), mint("POST", `/events/${real.id}/first`)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual([(await find(mint.event.id)).plan, (await find(real.id)).plan], ["trial", "first"]);

  const ton = await signUp("ton@x.co");
  fill(ton.event.id, 50);
  assert.equal((await ton("POST", `/events/${ton.event.id}/photos`, photoForm())).status, 201);
  const next = (await ton("POST", "/events", { name: "Next" })).data.event;
  assert.equal((await ton("POST", `/events/${next.id}/first`)).status, 409, "the first event is in real use");
  assert.equal((await mint("POST", `/events/${next.id}/first`)).status, 404, "another studio's event");
});

test("a full free event refuses photos on ordinary days, and keeps taking them on the day itself", async () => {
  const { mint, fill, find } = await site();
  const id = mint.event.id;
  fill(id, 300);
  const send = async () => (await mint("POST", `/events/${id}/photos`, photoForm())).status;
  assert.equal(await send(), 402);
  for (const [days, status] of [[0, 201], [-1, 201], [1, 402], [-2, 402]]) {
    await mint("PATCH", `/events/${id}`, { dateText: dayText(days) });
    assert.equal(await send(), status, `${days} days away`);
  }
  await mint("PATCH", `/events/${id}`, { dateText: dayText(0) });
  assert.deepEqual((await find(id)).photoLimit, { base: 300, most: 1300 });
});

test("the admin pages do not exist for anyone else", async () => {
  const { mint, login, call, member } = await site();
  const { id } = await member("mint@x.co");
  const staff = await login("staff-pin");
  for (const as of [mint, staff]) {
    for (const path of ["/manage/overview", "/manage/members", `/manage/members/${id}`, "/manage/settings"]) assert.equal((await as("GET", path)).status, 404, path);
    assert.equal((await as("PATCH", "/manage/settings", { firstPhotos: 1000 })).status, 404);
    for (const path of [`/manage/members/${id}/suspend`, `/manage/members/${id}/delete`, `/manage/events/${mint.event.id}/open`, `/manage/events/${mint.event.id}/extend`]) {
      assert.equal((await as("POST", path, { on: true, email: "mint@x.co", plan: "brand", days: 30 })).status, 404, path);
    }
  }
  assert.equal((await call("GET", "/manage/overview")).status, 401);
  assert.equal((await mint("GET", "/events")).data.events[0].plan, "first");
});

test("the overview counts how far people got, without the admin or samples", async () => {
  const { boss, mint, signUp, call } = await site();
  await signUp("quiet@x.co");
  await mint("POST", `/events/${mint.event.id}/photos`, photoForm());
  const card = (await mint("POST", `/events/${mint.event.id}/strips`, stripForm())).data;
  await call("GET", `/public/photo/${card.uuid}`);
  await mint("POST", `/events/${mint.event.id}/plan`, { plan: "brand", contact: "0811111111" });
  const { data } = await boss("GET", "/manage/overview");
  assert.deepEqual(data.total, { joined: 2, made: 1, opened: 1, again: 0, asked: 1, paid: 0 });
  assert.equal(data.weeks.length, 1);
  assert.equal(new Date(data.weeks[0].week).getUTCDay(), 1, "weeks start on Monday");
  assert.deepEqual([data.cards7, data.firstEvents], [1, 3]);
});

test("the admin finds a member, opens an event for free and keeps an album longer", async () => {
  const { boss, mint, find, member } = await site();
  const found = await member("MINT@");
  assert.deepEqual([found.email, found.name, found.events], ["mint@x.co", "Mint Studio", 1]);
  assert.equal((await boss("GET", "/manage/members?q=%25")).data.total, 0, "a % is only a letter");
  const id = mint.event.id;
  const before = await find(id);
  assert.equal((await boss("POST", `/manage/events/${id}/extend`, { days: 30 })).status, 200);
  const after = await find(id);
  assert.equal(Math.round((Date.parse(after.expiresAt) - Date.parse(before.expiresAt)) / DAY), 30);
  await mint("PATCH", `/events/${id}`, { name: "Renamed" });
  assert.equal((await find(id)).expiresAt, after.expiresAt, "the owner's own edits keep the days given");

  await mint("POST", `/events/${id}/plan`, { plan: "signature", contact: "0811111111" });
  assert.equal((await boss("POST", `/manage/events/${id}/open`, { plan: "toString" })).status, 400);
  assert.equal((await boss("POST", `/manage/events/${id}/open`, { plan: "brand" })).status, 200);
  const open = await find(id);
  assert.deepEqual([open.plan, open.askedPlan, open.photoLimit], ["brand", null, null]);
  assert.equal((await boss("GET", "/manage/overview")).data.total.paid, 0, "a gift is not a sale");
});

test("a suspended account is signed out and cannot return until it is let back in", async () => {
  const { boss, mint, call, member, age } = await site();
  const { id } = await member("mint@x.co");
  const { invite, pin } = (await mint("GET", "/team")).data;
  assert.equal((await boss("POST", `/manage/members/${id}/suspend`, { on: true })).status, 200);
  assert.equal((await mint("GET", "/events")).status, 401);
  assert.equal((await call("POST", "/auth/join", { invite, pin })).status, 403);
  const enter = async () => {
    age(120);
    const { localCode } = (await call("POST", "/auth/code", { email: "mint@x.co" })).data;
    return (await call("POST", "/auth/verify", { email: "mint@x.co", code: localCode })).status;
  };
  assert.equal(await enter(), 403);
  assert.equal((await boss("POST", `/manage/members/${id}/suspend`, { on: false })).status, 200);
  assert.equal(await enter(), 200);
  const own = await member("boss@phodee.test");
  for (const act of ["suspend", "delete"]) assert.equal((await boss("POST", `/manage/members/${own.id}/${act}`, { on: true, email: own.email })).status, 400);
});

test("deleting an account removes everything of that account and nothing of anyone else's", async () => {
  const c = await site();
  const { boss, mint, member, sqlite } = c;
  const ton = await c.signUp("ton@x.co", "Ton");
  for (const as of [mint, ton]) {
    await as("POST", `/events/${as.event.id}/photos`, photoForm());
    await as("POST", `/events/${as.event.id}/strips`, stripForm());
  }
  await mint("POST", "/events", { name: "Second" });
  await mint("POST", `/events/${mint.event.id}/plan`, { plan: "brand", contact: "0811111111" });
  const { id } = await member("mint@x.co");
  assert.equal((await boss("POST", `/manage/members/${id}/delete`, { email: "ton@x.co" })).status, 400);
  const left: number[] = [];
  for (let i = 0; i < 2; i++) left.push((await boss("POST", `/manage/members/${id}/delete`, { email: "Mint@x.co " })).data.left);
  assert.deepEqual(left, [1, 0]);
  const tables = sqlite.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).all().map((t: any) => t.name);
  for (const t of tables) {
    const rows = JSON.stringify(sqlite.prepare(`SELECT * FROM ${t}`).all());
    assert.equal(rows.includes("mint@x.co") || rows.includes(mint.event.id), false, t);
    if (t !== "admin_log") assert.equal(rows.includes(mint.studioId), false, t);
  }
  assert.equal((await ton("GET", "/events")).data.events[0].photoCount, 1);
  assert.equal((await ton("GET", "/events")).data.events[0].stripCount, 1);
  c.age(120);
  assert.equal((await (await c.signIn("mint@x.co"))("GET", "/auth/me")).data.needsSetup, true, "the same email may start again");
});

test("what is free is set by the admin, applies at once and is written down", async () => {
  const { boss, mint, find, call, signUp } = await site();
  const set = async (body: unknown) => await boss("PATCH", "/manage/settings", body);
  assert.equal((await set({ line: "javascript:alert(1)" })).status, 400);
  assert.equal((await set({ email: "not an email" })).status, 400);
  const { offer } = (await set({ firstFree: false, firstPhotos: 5, trialPhotos: 80, trialDays: 10, line: "@phodee" })).data;
  assert.deepEqual(offer, { firstFree: false, firstPhotos: 50, trialPhotos: 80, trialDays: 10, line: "@phodee", operator: "", email: "" });
  assert.deepEqual((await call("GET", "/public/offer")).data, offer);
  assert.equal((await find(mint.event.id)).photoLimit.base, 50);
  const ton = await signUp("ton@x.co");
  assert.deepEqual([ton.event.plan, ton.event.retentionDays], ["trial", 10]);
  assert.equal((await ton("GET", "/events")).data.free, "");
  await set({ line: "" });
  const named = (await set({ operator: "  Phodee   Team ", email: "hello@phodee.test" })).data.offer;
  assert.deepEqual([named.operator, named.email], ["Phodee Team", "hello@phodee.test"]);
  assert.equal((await call("GET", "/public/offer")).data.email, "hello@phodee.test");
  const { log } = (await boss("GET", "/manage/settings")).data;
  assert.equal(log.length, 3);
  assert.match(log[2].detail, /firstFree: true → false/);
});
