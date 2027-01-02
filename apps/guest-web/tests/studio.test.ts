import assert from "node:assert/strict";
import { test } from "node:test";
import { LUT_BYTES, PLAIN } from "../src/lib/develop.ts";
import { groupPhotos } from "../src/studio/groups.ts";
import { localCloud, photoForm, stripForm } from "./cloud-env.ts";

for (const oldSchema of [false, true]) {
  test(`photos on a card are marked, and only those (${oldSchema ? "old" : "new"} database)`, async () => {
    const cloud = localCloud({ oldSchema });
    const own = await cloud.signUp("a@x.co");
    const other = await cloud.signUp("b@x.co", "Other");
    const base = `/events/${own.event.id}`;
    for (let i = 0; i < 3; i++) assert.equal((await own("POST", `${base}/photos`, photoForm(""))).status, 201);
    await other("POST", `/events/${other.event.id}/photos`, photoForm(""));
    const list = async () => (await own("GET", `${base}/photos`)).data.photos as { id: string; made: boolean }[];
    const before = await list();
    assert.deepEqual(before.map((p) => p.made), [false, false, false]);

    const strange = (await other("GET", `/events/${other.event.id}/photos`)).data.photos[0].id;
    const ids = [before[0].id, before[2].id, before[0].id, strange, "'; DROP TABLE strips"].join(",");
    assert.equal((await own("POST", `${base}/strips`, stripForm({ photoIds: ids }))).status, 201);
    assert.deepEqual((await list()).map((p) => p.made), [true, false, true]);
    assert.equal((await other("GET", `/events/${other.event.id}/photos`)).data.photos[0].made, false);

    // The practice card of a new studio uses no photo of the event.
    await own("POST", `${base}/strips`, stripForm({ sample: "1", photoIds: before[1].id }));
    assert.equal((await list())[1].made, false);
    // Cards from a page opened before this existed still work.
    assert.equal((await own("POST", `${base}/strips`, stripForm())).status, 201);
  });

  test(`a phone signs in once with the QR (${oldSchema ? "old" : "new"} database)`, async () => {
    const cloud = localCloud({ oldSchema });
    const own = await cloud.signUp("a@x.co");
    const made = await own("POST", "/phone-link", { eventId: own.event.id });
    assert.equal(made.status, 201);
    const { code } = made.data;
    assert.match(code, /^[a-f0-9]{32}$/);
    assert.equal(JSON.stringify(cloud.sqlite.prepare("SELECT * FROM phone_links").all()).includes(code), false);
    assert.deepEqual((await own("POST", "/phone-link/check", { code })).data, { used: false, open: true });

    const phone = await cloud.call("POST", "/auth/phone", { code });
    assert.equal(phone.status, 200);
    assert.equal(phone.data.eventId, own.event.id);
    const me = (await cloud.call("GET", "/auth/me", undefined, phone.cookie)).data;
    assert.equal(me.role, "staff");
    assert.equal(me.studioId, own.studioId);
    assert.equal((await cloud.call("POST", `/events/${own.event.id}/photos`, photoForm(""), phone.cookie)).status, 201);
    // A helper's rights only.
    assert.equal((await cloud.call("DELETE", `/events/${own.event.id}`, undefined, phone.cookie)).status, 403);
    assert.equal((await cloud.call("GET", "/team", undefined, phone.cookie)).status, 403);

    assert.deepEqual((await own("POST", "/phone-link/check", { code })).data, { used: true, open: false });
    const again = await cloud.call("POST", "/auth/phone", { code });
    assert.equal(again.status, 410);
    assert.equal(again.cookie, "");
  });
}

test("the phone QR expires, needs a signed-in person, and stays inside its studio", async () => {
  const cloud = localCloud();
  const own = await cloud.signUp("a@x.co");
  const other = await cloud.signUp("b@x.co", "Other");
  assert.equal((await cloud.call("POST", "/phone-link", { eventId: own.event.id })).status, 401);
  assert.equal((await other("POST", "/phone-link", { eventId: own.event.id })).status, 404);

  const link = async () => (await own("POST", "/phone-link", { eventId: own.event.id })).data.code as string;
  const late = await link();
  assert.deepEqual((await other("POST", "/phone-link/check", { code: late })).data, { used: false, open: false });
  cloud.sqlite.prepare("UPDATE phone_links SET expires_at = expires_at - 301").run();
  assert.equal((await cloud.call("POST", "/auth/phone", { code: late })).status, 410);
  for (const code of ["", "x", "0".repeat(32), "' OR 1=1 --"]) assert.equal((await cloud.call("POST", "/auth/phone", { code })).status, 410);

  // Signed in elsewhere: refused, and the QR is still good for the right phone.
  const code = await link();
  assert.equal((await other("POST", "/auth/phone", { code })).data.code, "OTHER_STUDIO");
  // The owner's own phone stays an owner's phone.
  const same = await own("POST", "/auth/phone", { code });
  assert.equal(same.status, 200);
  assert.equal(same.cookie, "");
  assert.equal((await own("GET", "/auth/me")).data.role, "owner");

  // A new PIN shuts helpers out, so it closes a waiting QR and the phones already in.
  const phone = await cloud.call("POST", "/auth/phone", { code: await link() });
  const waiting = await link();
  await own("POST", "/team/pin");
  assert.equal((await cloud.call("GET", "/events", undefined, phone.cookie)).status, 401);
  assert.equal((await cloud.call("POST", "/auth/phone", { code: waiting })).status, 410);
});

test("two phones scanning together: only one gets in", async () => {
  const cloud = localCloud();
  const own = await cloud.signUp("a@x.co");
  const { code } = (await own("POST", "/phone-link", { eventId: own.event.id })).data;
  const both = await Promise.all([1, 2].map(() => cloud.call("POST", "/auth/phone", { code })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 410]);
});

test("guessing phone codes is slowed down", async () => {
  const cloud = localCloud();
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await cloud.call("POST", "/auth/phone", { code: "0".repeat(32) }, "", "9.9.9.9")).status;
  assert.equal(last, 429);
});

test("photos taken together make one group", () => {
  const at = (sec: number, made = false) => ({ id: `p${sec}`, createdAt: new Date(Date.UTC(2027, 1, 14, 12, 0, sec)).toISOString(), made });
  const groups = groupPhotos([at(300), at(290), at(270), at(100, true), at(90, true), at(0)]);
  assert.deepEqual(groups.map((g) => g.items.length), [3, 2, 1]);
  assert.deepEqual(groups.map((g) => g.done), [false, true, false]);
  // Works the other way round too, for the oldest-first list.
  assert.deepEqual(groupPhotos([at(0), at(90), at(100)]).map((g) => g.items.length), [1, 2]);
  assert.deepEqual(groupPhotos([]), []);
});

for (const oldSchema of [false, true]) {
  test(`the look of the cards is shared by the team's devices (${oldSchema ? "old" : "new"} database)`, async () => {
    const cloud = localCloud({ oldSchema });
    const own = await cloud.signUp("a@x.co");
    const other = await cloud.signUp("b@x.co", "Other");
    const path = `/events/${own.event.id}/style`;
    const kept = async () => (await own("GET", "/events")).data.events[0].cardStyle;
    assert.equal(await kept(), null);
    const look = { templateId: "film-4", paper: "#0B1B2B", fit: "contain", tone: "warm", lab: { warmth: 12, bad: "x" }, words: { title: "ก", subtitle: "", footer: "ข" }, base: "arch-3", said: "{}", extra: 1 };
    const { code } = (await own("POST", "/phone-link", { eventId: own.event.id })).data;
    const phone = await cloud.call("POST", "/auth/phone", { code });
    const first = await cloud.call("POST", path, look, phone.cookie);
    assert.equal(first.status, 200);
    const { extra: _, ...same } = look;
    assert.deepEqual(await kept(), { ...same, lab: { warmth: 12 }, at: first.data.at });
    const second = await own("POST", path, { ...look, paper: "red; }" });
    assert.ok(second.data.at > first.data.at);
    assert.equal((await kept()).paper, "");
    assert.equal((await other("POST", path, look)).status, 404);
    assert.equal((await cloud.call("POST", path, look)).status, 401);
    assert.equal((await own("POST", path, {})).status, 400);
  });
}

test("the owner deletes a card: its link closes, its print is cancelled, the photo stays", async () => {
  const cloud = localCloud();
  const own = await cloud.signUp("a@x.co");
  const other = await cloud.signUp("b@x.co", "Other");
  const base = `/events/${own.event.id}`;
  await own("POST", `${base}/photos`, photoForm(""));
  const a = (await own("POST", `${base}/strips`, stripForm())).data;
  const b = (await own("POST", `${base}/strips`, stripForm())).data;
  const { code } = (await own("POST", "/phone-link", { eventId: own.event.id })).data;
  const phone = await cloud.call("POST", "/auth/phone", { code });
  assert.equal((await cloud.call("DELETE", `/strips/${a.id}`, undefined, phone.cookie)).status, 403);
  assert.equal((await other("DELETE", `/strips/${a.id}`)).status, 404);
  const job = (id: string, status: string) =>
    cloud.sqlite
      .prepare("INSERT INTO print_queue (id, studio_id, event_id, strip_uuid, print_r2_key, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'x', ?, '', '')")
      .run(id, own.studioId, own.event.id, a.uuid, status);
  job("p1", "printing");
  assert.equal((await own("DELETE", `/strips/${a.id}`)).status, 409);
  cloud.sqlite.prepare("UPDATE print_queue SET status = 'queued'").run();
  assert.equal((await own("DELETE", `/strips/${a.id}`)).status, 200);
  assert.equal((cloud.sqlite.prepare("SELECT status FROM print_queue").get() as any).status, "cancelled");
  assert.deepEqual((await own("GET", `${base}/strips`)).data.strips.map((s: any) => s.uuid), [b.uuid]);
  assert.equal((await cloud.call("GET", `/public/photo/${a.uuid}`)).status, 410);
  assert.equal((await cloud.call("GET", `/public/photo/${b.uuid}`)).status, 200);
  assert.equal((await own("GET", `${base}/photos`)).data.photos.length, 1);
});

test("fine settings of the cards are kept clean with the event, and a look file they use is not deleted", async () => {
  const cloud = localCloud();
  const own = await cloud.signUp("a@x.co");
  const fd = new FormData();
  fd.append("name", "ฟิล์มของฉัน");
  fd.append("table", new Blob([new Uint8Array(LUT_BYTES)]), "t.bin");
  const lut = (await own("POST", "/luts", fd)).data.lut.id;
  const path = `/events/${own.event.id}/style`;
  const kept = async () => (await own("GET", "/events")).data.events[0].cardStyle;
  const look = { templateId: "film-4", tone: "original", words: {}, fine: { lut, exposure: 50, angle: 9, evil: 1 } };
  assert.equal((await own("POST", path, look)).status, 200);
  assert.deepEqual((await kept()).fine, { ...PLAIN, lut, exposure: 2 });
  assert.equal((await own("DELETE", `/luts/${lut}`)).status, 409);
  await own("POST", path, { ...look, fine: null });
  assert.equal((await kept()).fine, undefined);
  assert.equal((await own("DELETE", `/luts/${lut}`)).status, 200);
});
