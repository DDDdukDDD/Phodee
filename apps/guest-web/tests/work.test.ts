import assert from "node:assert/strict";
import { test } from "node:test";
import { JPEG, localCloud, photoForm, stripForm } from "./cloud-env.ts";

const ALL = ["backdrop", "roam", "booth"];
const shot = (duty: string, extra: Record<string, string> = {}) => {
  const fd = photoForm("");
  fd.append("duty", duty);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
};

async function setup(oldSchema = false, duties = ALL) {
  const cloud = localCloud({ oldSchema });
  const own = await cloud.signUp("a@x.co");
  const event = (await own("POST", "/events", { name: "Mint & Ton", kind: "wedding", duties })).data.event;
  const base = `/events/${event.id}`;
  const list = async (q = "", as: any = own) => (await as("GET", `${base}/photos${q}`)).data.photos as any[];
  const album = () => JSON.parse(cloud.open.files.get(`albums/${event.id}.json`)!.bytes.toString());
  const join = async (duty: string, name: string) => {
    const { code } = (await own("POST", `${base}/crew`, { duty })).data;
    const res = await cloud.call("POST", `/public/crew/${code}`, { name });
    assert.equal(res.status, 201);
    return Object.assign((m: string, p: string, b?: unknown) => cloud.call(m, p, b, res.cookie), { code });
  };
  return { cloud, own, event, base, list, album, join };
}

for (const oldSchema of [false, true]) {
  test(`each duty decides what guests see (${oldSchema ? "old" : "new"} database)`, async () => {
    const { own, event, base, list, album } = await setup(oldSchema);
    assert.deepEqual(event.duties, ALL);
    for (const d of [...ALL, "device"]) assert.equal((await own("POST", `${base}/photos`, shot(d))).status, 201);
    assert.deepEqual(album().items.map((i: any) => i.duty), ["backdrop"]);
    assert.deepEqual((await list("?duty=roam&state=wait")).length, 1);

    const [roam] = await list("?duty=roam");
    const [booth] = await list("?duty=booth");
    await own("POST", `${base}/release`, { ids: [roam.id, booth.id], to: "out" });
    assert.equal((await own("POST", `${base}/share`)).data.shared, 1);
    assert.deepEqual(album().items.map((i: any) => i.duty).sort(), ["backdrop", "roam"], "card photos stay out");

    await own("POST", `${base}/release`, { ids: [roam.id], to: "hidden" });
    assert.deepEqual(album().items.map((i: any) => i.duty), ["backdrop"]);
    assert.equal((await own("POST", `${base}/share`)).data.shared, 0);
    await own("POST", `${base}/release`, { ids: [roam.id], to: "out" });
    await own("POST", `${base}/share`);
    assert.equal(album().items.length, 2, "a hidden photo can come back");
  });
}

test("releasing by itself starts with the next photo, not the ones waiting", async () => {
  const { own, base, album, list } = await setup();
  await own("POST", `${base}/photos`, shot("roam"));
  assert.equal((await own("PATCH", base, { roamAuto: true })).data.event.roamAuto, true);
  await own("POST", `${base}/photos`, shot("roam"));
  await own("POST", `${base}/share`);
  assert.equal(album().items.length, 1);
  assert.equal((await list("?duty=roam&state=wait")).length, 1);
  assert.equal((await own("POST", `${base}/release`, { all: true, to: "out" })).data.changed, 1);
  await own("POST", `${base}/share`);
  assert.equal(album().items.length, 2);
});

test("a photo sent twice after a lost answer appears once", async () => {
  const { own, base, list } = await setup();
  const code = "ab".repeat(10);
  const taken = new Date(Date.now() - 3600e3).toISOString();
  assert.equal((await own("POST", `${base}/photos`, shot("backdrop", { sourceId: code, takenAt: taken }))).status, 201);
  assert.equal((await own("POST", `${base}/photos`, shot("backdrop", { sourceId: code }))).data.again, true);
  const all = await list();
  assert.equal(all.length, 1);
  assert.equal(all[0].takenAt, taken);
});

test("a team photographer gets one event and one duty, nothing else", async () => {
  const { cloud, own, event, base, list, join } = await setup();
  await own("POST", `${base}/photos`, shot("backdrop"));
  await own("POST", `${base}/photos`, shot("booth"));
  const second = (await own("POST", "/events", { name: "Other", duties: ALL })).data.event;
  const bee = await join("roam", "ช่างบี");
  assert.equal((await cloud.call("GET", `/public/crew/${bee.code}`)).data.duty, "roam");

  const me = (await bee("GET", "/auth/me")).data;
  assert.equal(me.role, "staff");
  assert.deepEqual([me.member.duty, me.member.name, me.member.eventId], ["roam", "ช่างบี", event.id]);
  assert.deepEqual((await bee("GET", "/events")).data.events.map((e: any) => e.id), [event.id]);
  // Whatever duty the page asks for, the photo is filed under their own.
  assert.equal((await bee("POST", `${base}/photos`, shot("backdrop"))).status, 201);
  const mine = await list("?duty=backdrop", bee);
  assert.deepEqual(mine.map((p) => p.duty), ["roam"]);

  const [front] = await list("?duty=backdrop");
  assert.equal((await bee("GET", front.url.slice(4))).status, 404);
  assert.equal((await bee("GET", mine[0].url.slice(4))).status, 200);
  assert.equal((await bee("POST", `${base}/release`, { ids: [front.id], to: "hidden" })).data.changed, 0);
  for (const [m, p, b] of [
    ["GET", `/events/${second.id}/photos`], ["POST", `/events/${second.id}/photos`, shot("roam")], ["PATCH", base, { name: "x" }], ["DELETE", base],
    ["POST", `${base}/crew`, { duty: "roam" }], ["POST", `${base}/practice`, {}], ["POST", `${base}/strips`, stripForm()], ["GET", "/team"], ["GET", "/admin/studio"],
    ["POST", "/phone-link", { eventId: event.id }], ["POST", `/photos/${front.id}/share`, { on: false }], ["DELETE", `/photos/${mine[0].id}`],
    ["GET", `${base}/strips`], ["POST", `${base}/sections`, { action: "add", name: "x" }],
  ] as [string, string, any?][]) {
    assert.equal((await bee(m, p, b)).status, 403, `${m} ${p}`);
  }
  assert.equal((await list()).length, 3);

  const work = (await own("GET", `${base}/work`)).data;
  assert.deepEqual(work.people.map((p: any) => [p.name, p.duty, p.photos]), [["ช่างบี", "roam", 1]]);
  assert.equal((await own("DELETE", `${base}/crew`, { person: work.people[0].id })).status, 200);
  assert.equal((await bee("GET", "/events")).status, 401);
  assert.equal((await cloud.call("POST", `/public/crew/${bee.code}`, { name: "อีกครั้ง" })).status, 404, "the old QR is closed");
});

test("invites: only for duties of the event, a fresh one closes the old, owners are not moved out", async () => {
  const { cloud, own, base, event } = await setup(false, ["backdrop"]);
  assert.equal((await own("POST", `${base}/crew`, { duty: "roam" })).status, 400);
  const a = (await own("POST", `${base}/crew`, { duty: "backdrop" })).data.code;
  assert.equal((await own("POST", `${base}/crew`, { duty: "backdrop" })).data.code, a);
  const b = (await own("POST", `${base}/crew`, { duty: "backdrop", fresh: true })).data.code;
  assert.notEqual(a, b);
  assert.equal((await cloud.call("GET", `/public/crew/${a}`)).status, 404);
  assert.equal((await own("POST", `/public/crew/${b}`, { name: "x" })).status, 409);
  assert.equal((await cloud.call("POST", `/public/crew/${b}`, { name: " " })).status, 400);
  const other = await cloud.signUp("b@x.co", "Other");
  for (const [m, p, body] of [["GET", `${base}/work`], ["POST", `${base}/crew`, { duty: "backdrop" }], ["POST", `${base}/release`, { all: true, to: "out" }], ["POST", `${base}/practice`, {}]] as [string, string, any?][])
    assert.equal((await other(m, p, body)).status, 404);
  assert.equal((await own("DELETE", `/events/${event.id}`)).status, 200);
  assert.equal(cloud.sqlite.prepare("SELECT COUNT(*) AS n FROM event_invites").get().n, 0);
});

test("the practice run needs the right code and can be started again", async () => {
  const { cloud, own, base, event } = await setup();
  const { code } = (await own("POST", `${base}/practice`, { done: "camera" })).data.practice;
  assert.equal((await cloud.call("POST", `/public/practice/${event.id}/${"0".repeat(16)}`)).status, 404);
  assert.equal((await cloud.call("POST", `/public/practice/${event.id}/${code}`)).status, 200);
  await own("POST", `${base}/practice`, { done: "net", speed: 900 });
  const p = (await own("GET", `${base}/work`)).data.practice;
  assert.ok(p.camera && p.net && p.scan);
  assert.equal(p.speed, 900);
  assert.equal(p.code, undefined);
  const again = (await own("POST", `${base}/practice`, { again: true })).data.practice;
  assert.notEqual(again.code, code);
  assert.equal(again.scan, undefined);
});

test("the practice run times one photo from the camera to the guest's phone", async () => {
  const { cloud, own, base, event, list, album } = await setup();
  const practice = async () => (await own("GET", `${base}/work`)).data.practice;
  const { code } = (await own("POST", `${base}/practice`, {})).data.practice;
  const phone = (uuid?: string) => cloud.call("POST", `/public/practice/${event.id}/${code}`, uuid ? { uuid } : undefined);
  // Nothing is timed before a phone has the album open.
  await own("POST", `${base}/photos`, shot("backdrop"));
  await phone(album().items[0].uuid);
  assert.equal((await practice()).reach, undefined);
  await phone();
  await own("POST", `${base}/photos`, shot("backdrop", { age: "4000" }));
  // Only the timed photo counts, and how it is timed stays inside.
  const timed = JSON.parse(cloud.sqlite.prepare("SELECT practice FROM events WHERE id = ?").get(event.id).practice).shot;
  assert.equal((await practice()).shot, undefined);
  const uuidOf = (id: string) => cloud.sqlite.prepare("SELECT uuid FROM strips WHERE id = ?").get(`str-${id}`).uuid;
  const other = (await list("?duty=backdrop")).find((p) => p.id !== timed.id);
  await phone(uuidOf(other.id));
  assert.equal((await practice()).reach, undefined);
  await phone(uuidOf(timed.id));
  const { reach } = await practice();
  assert.ok(reach >= 4 && reach < 8, String(reach));
  // Once more: the time goes, the rest of the run stays. A photo chosen first counts from its release.
  await own("POST", `${base}/practice`, { again: "reach" });
  assert.equal((await practice()).reach, undefined);
  assert.ok((await practice()).scan);
  await own("POST", `${base}/photos`, shot("roam", { age: "30000" }));
  const [held] = await list("?duty=roam");
  await own("POST", `${base}/release`, { ids: [held.id], to: "out" });
  await own("POST", `${base}/share`);
  await phone(uuidOf(held.id));
  assert.ok((await practice()).reach < 4);
});

test("studio first, without an event; contact shows to guests only when allowed", async () => {
  const { cloud } = await setup();
  const ton = await cloud.signIn("ton@x.co");
  const made = await ton("POST", "/setup", { only: "studio", studioName: "Ton Photo", phone: "081-234 5678", lineId: "@ton" });
  assert.equal(made.data.event, null);
  assert.deepEqual((await ton("GET", "/events")).data.events, []);
  assert.equal((await ton("GET", "/auth/me")).data.needsSetup, false);
  const e = (await ton("POST", "/events", { name: "A", duties: ["roam"], coverText: { words: "A & B", x: 900, color: "red" } })).data.event;
  assert.deepEqual([e.coverText.x, e.coverText.color], [100, "#ffffff"]);
  const album = () => JSON.parse(cloud.open.files.get(`albums/${e.id}.json`)!.bytes.toString());
  assert.equal(album().contact.lineId, "@ton");
  await ton("PATCH", "/admin/studio", { contactOn: false });
  await ton("GET", `/events/${e.id}/work`);
  assert.equal(album().contact, undefined);
  assert.equal((await ton("GET", "/admin/studio")).data.phone, "081-234 5678");

  const fd = new FormData();
  fd.append("file", new File([JPEG], "c.jpg", { type: "image/jpeg" }));
  const cover = (await ton("POST", `/events/${e.id}/cover`, fd)).data.coverUrl;
  assert.equal(album().coverUrl, cover);
});

test("parts of the day follow the time each photo was taken, and old photos are filed again", async () => {
  const { own, base, list, album } = await setup();
  const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const at = (t: string) => new Date(`${day}T${t}:00+07:00`).toISOString();
  for (const t of ["06:30", "09:00", "19:00", "01:30"]) await own("POST", `${base}/photos`, shot("backdrop", { takenAt: at(t) }));
  assert.equal((await own("POST", `${base}/sections`, { action: "plan", parts: [{ name: "งานเย็น", start: "18:00" }, { name: "พิธีเช้า", start: "07:00" }] })).status, 200);
  const by = Object.fromEntries((await list()).map((p) => [p.takenAt, p.folder]));
  assert.deepEqual(["06:30", "09:00", "19:00", "01:30"].map((t) => by[at(t)]), ["พิธีเช้า", "พิธีเช้า", "งานเย็น", "งานเย็น"]);
  assert.deepEqual(album().folders, ["พิธีเช้า", "งานเย็น"]);
  await own("POST", `${base}/photos`, shot("backdrop", { takenAt: at("20:00") }));
  assert.equal(album().items.filter((i: any) => i.folder === "งานเย็น").length, 3);
  assert.equal((await own("PATCH", base, { shareAll: false })).data.event.folderTimes["งานเย็น"], "18:00");
  assert.equal((await own("POST", `${base}/sections`, { action: "plan", parts: [{ name: "x", start: "25:00" }] })).status, 400);
});

test("the studio's logo goes to guests, the customer's links do not", async () => {
  const { cloud, own, event, base, album, join } = await setup();
  const fd = new FormData();
  fd.append("file", new File([JPEG], "logo.jpg", { type: "image/jpeg" }));
  assert.equal((await own("POST", "/admin/studio/logo", fd)).status, 200);
  const bad = new FormData();
  bad.append("file", new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }));
  assert.equal((await own("POST", "/admin/studio/logo", bad)).status, 415);
  await own("PATCH", base, { links: { full: "https://1drv.ms/f/abc", video: "javascript:alert(1)" } });
  const mine = (await own("GET", "/events")).data.events.find((e: any) => e.id === event.id);
  assert.deepEqual(mine.links, { full: "https://1drv.ms/f/abc", video: "" });
  assert.match(album().contact.logoUrl, /studios\/.*logo_/);
  assert.ok(!JSON.stringify(album()).includes("1drv.ms"));
  const crew = await join("backdrop", "Ton");
  assert.ok(!JSON.stringify((await crew("GET", "/events")).data).includes("1drv.ms"));
  assert.equal((await crew("POST", "/admin/studio/logo", fd)).status, 403);
  assert.ok(cloud);
});

test("cards made are listed apart from photos seen as taken", async () => {
  const { own, base } = await setup();
  await own("POST", `${base}/photos`, shot("backdrop"));
  assert.equal((await own("GET", `${base}/strips`)).data.total, 1);
  assert.equal((await own("GET", `${base}/strips?made=1`)).data.total, 0);
});

test("an event of another kind keeps the studio's own word for it", async () => {
  const { own } = await setup();
  const made = (await own("POST", "/events", { name: "บวชน้องเอ", kind: "other", kindName: "งานบวช", duties: ["backdrop"] })).data.event;
  assert.equal(made.kindName, "งานบวช");
  const path = `/events/${made.id}`;
  assert.equal((await own("PATCH", path, { name: "บวชน้องบี" })).data.event.kindName, "งานบวช");
  assert.equal((await own("PATCH", path, { kind: "wedding", kindName: "" })).data.event.kindName, "");
});
