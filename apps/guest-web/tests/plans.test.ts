import assert from "node:assert/strict";
import { test } from "node:test";
import { localCloud, withResend } from "./cloud-env.ts";

const DAY = 864e5;

async function shop() {
  const c = localCloud();
  c.env.ADMIN_EMAIL = " Boss@Phodee.test ";
  const boss = await c.signUp("boss@phodee.test", "Phodee");
  const mint = await c.signUp("mint@x.co");
  const plan = async (as = mint) => (await as("GET", "/events")).data.events.find((e: any) => e.id === as.event.id);
  const list = async () => (await boss("GET", "/plan-requests")).data.requests;
  return { ...c, boss, mint, plan, list, path: `/events/${mint.event.id}/plan` };
}

test("asking for a plan changes nothing until the person who runs Phodee opens it", async () => {
  const { boss, mint, plan, list, path } = await shop();
  assert.equal((await mint("POST", path, { plan: "brand", contact: "081 234 5678" })).status, 201);
  let ev = await plan();
  assert.deepEqual([ev.plan, ev.retentionDays, ev.askedPlan], ["first", 7, "brand"]);

  const [row] = await list();
  assert.deepEqual([row.status, row.plan, row.contact, row.studio, row.email], ["waiting", "brand", "081 234 5678", "Mint Studio", "mint@x.co"]);
  assert.equal((await boss("POST", `/plan-requests/${row.id}/open`, { plan: "brand" })).status, 200);
  ev = await plan();
  assert.deepEqual([ev.plan, ev.retentionDays, ev.askedPlan], ["brand", 90, null]);
  // Counted from the event day, 14 February 2027.
  assert.ok(Date.parse(ev.expiresAt) >= Date.parse("2027-02-14") + 90 * DAY);

  assert.equal((await boss("POST", `/plan-requests/${row.id}/open`, { plan: "brand" })).status, 409, "only once");
  assert.equal((await list())[0].status, "opened");
  assert.equal((await mint("POST", path, { plan: "brand", contact: "081" })).status, 400, "already on it");
});

test("nobody but the admin's own email can see or open requests", async () => {
  const c = await shop();
  await c.mint("POST", c.path, { plan: "signature", contact: "line-mint" });
  const [row] = await c.list();
  const pin = await c.login("owner-pin");
  const staff = await c.login("staff-pin");
  for (const as of [c.mint, pin, staff]) {
    assert.equal((await as("GET", "/plan-requests")).status, 404);
    assert.equal((await as("POST", `/plan-requests/${row.id}/open`, { plan: "signature" })).status, 404);
    assert.ok(!(await as("GET", "/auth/me")).data.admin);
  }
  assert.equal((await c.call("GET", "/plan-requests")).status, 401);
  assert.equal((await c.boss("GET", "/auth/me")).data.admin, true);

  // A helper of the admin's studio is not the admin.
  const { invite, pin: code } = (await c.boss("GET", "/team")).data;
  const joined = await c.call("POST", "/auth/join", { invite, pin: code });
  assert.equal(joined.status, 200);
  assert.equal((await c.call("GET", "/plan-requests", undefined, joined.cookie)).status, 404);

  // Without the setting there is no admin at all, not even an account with no email.
  c.env.ADMIN_EMAIL = "";
  for (const as of [c.boss, pin]) assert.equal((await as("GET", "/plan-requests")).status, 404);
  assert.equal((await c.plan()).plan, "first");
});

test("only the event's own owner may ask, with a real plan and a way to be reached", async () => {
  const c = await shop();
  const ton = await c.signUp("ton@x.co", "Ton Studio");
  const staff = await c.login("staff-pin");
  const good = { plan: "signature", contact: "0812345678" };
  assert.equal((await ton("POST", c.path, good)).status, 404);
  assert.equal((await ton("DELETE", c.path)).status, 404);
  assert.equal((await staff("POST", c.path, good)).status, 403);
  for (const plan of ["trial", "gold", "toString", undefined]) {
    assert.equal((await c.mint("POST", c.path, { ...good, plan })).status, 400);
  }
  assert.equal((await c.mint("POST", c.path, { plan: "brand", contact: "  " })).status, 400);
  assert.equal((await c.list()).length, 0);
});

test("an event has one open request, which can be changed or cancelled, and a changed one is not opened by mistake", async () => {
  const { boss, mint, plan, list, path } = await shop();
  await mint("POST", path, { plan: "signature", contact: "0811111111" });
  const [row] = await list();
  assert.equal((await mint("POST", path, { plan: "company", contact: "0822222222" })).status, 200);
  assert.equal((await list()).length, 1);
  const stale = await boss("POST", `/plan-requests/${row.id}/open`, { plan: "signature" });
  assert.deepEqual([stale.status, stale.data.code], [409, "PLAN_CHANGED"]);
  assert.equal((await plan()).plan, "first");

  assert.equal((await mint("DELETE", path)).status, 200);
  assert.equal((await list()).length, 0);
  assert.equal((await boss("POST", `/plan-requests/${row.id}/open`, { plan: "company" })).status, 409);

  await mint("POST", path, { plan: "pack", contact: "0811111111" });
  const [again] = await list();
  assert.equal((await boss("POST", `/plan-requests/${again.id}/decline`)).status, 200);
  assert.deepEqual([(await plan()).plan, (await plan()).askedPlan], ["first", null]);
});

test("changing a paid plan never shortens the album, and a pack counts the events it opened", async () => {
  const { boss, mint, plan, list, path } = await shop();
  for (const [ask, days] of [["brand", 90], ["pack", 90]] as const) {
    await mint("POST", path, { plan: ask, contact: "0811111111" });
    await boss("POST", `/plan-requests/${(await list())[0].id}/open`, { plan: ask });
    assert.deepEqual([(await plan()).plan, (await plan()).retentionDays], [ask, days]);
  }
  assert.equal((await list())[0].packUsed, 1);
});

test("too many requests in a day are refused", async () => {
  const { mint, path } = await shop();
  const got: number[] = [];
  for (let i = 0; i < 11; i++) got.push((await mint("POST", path, { plan: "brand", contact: "0811111111" })).status);
  assert.deepEqual([got[0], got[9], got[10]], [201, 200, 429]);
});

test("a deleted event takes its open request with it", async () => {
  const { mint, list, path } = await shop();
  await mint("POST", path, { plan: "brand", contact: "0811111111" });
  assert.equal((await mint("DELETE", `/events/${mint.event.id}`)).status, 200);
  assert.equal((await list()).length, 0);
});

test("the admin is emailed once per request, and a mail failure does not lose it", async () => {
  const { env, mint, list, path } = await shop();
  env.RESEND_API_KEY = "re_test";
  await withResend([[200]], async (sent) => {
    await mint("POST", path, { plan: "signature", contact: "line-mint" });
    await mint("POST", path, { plan: "brand", contact: "line-mint" });
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].to, ["boss@phodee.test"]);
    assert.match(sent[0].text, /Mint Studio[\s\S]*Signature[\s\S]*line-mint/);
  });
  await mint("DELETE", path);
  await withResend([[401, "invalid_api_key"]], async () => {
    assert.equal((await mint("POST", path, { plan: "signature", contact: "line-mint" })).status, 201);
  });
  assert.equal((await list()).length, 1);
});

test("each plan keeps what the price list says: album days, the booking button and no Phodee", async () => {
  const { boss, mint, plan, list, path, open } = await shop();
  await mint("PATCH", "/admin/studio", { bookingUrl: "https://lin.ee/mint" });
  const album = () => JSON.parse(String(open.files.get(`albums/${mint.event.id}.json`)!.bytes));
  const to = async (ask: string) => {
    await mint("POST", path, { plan: ask, contact: "0811111111" });
    assert.equal((await boss("POST", `/plan-requests/${(await list())[0].id}/open`, { plan: ask })).status, 200);
  };
  const keep = async (days: number) => (await mint("PATCH", `/events/${mint.event.id}`, { retentionDays: days })).data.event.retentionDays;
  await to("signature");
  assert.deepEqual([await keep(365), await keep(0), await keep(7), await keep(30)].map((d) => d <= 30 && d > 0), [true, true, true, true]);
  assert.equal(album().bookingUrl, undefined, "the button belongs to Brand");
  await to("brand");
  assert.deepEqual([await keep(365), (await plan()).plan], [90, "brand"]);
  assert.equal(album().bookingUrl, "https://lin.ee/mint");
  await to("company");
  assert.deepEqual([album().plan, album().bookingUrl], ["company", "https://lin.ee/mint"]);
});
