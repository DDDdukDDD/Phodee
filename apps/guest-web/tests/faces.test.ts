import assert from "node:assert/strict";
import test from "node:test";
import { like, packFace, readFace, SIZE, sortHits } from "../src/lib/faces.ts";
import { JPEG, localCloud } from "./cloud-env.ts";

// Three made-up people who have nothing in common, and the same person a little changed.
const axis = (k: number, lean = 0) => Array.from({ length: SIZE }, (_, i) => (i % 8 === k ? 1 : i % 8 === 7 ? lean : 0));
const ann = packFace(axis(0));
const annAgain = packFace(axis(0, 1));
const bob = packFace(axis(1));
const cat = packFace(axis(2));

async function party() {
  const cloud = localCloud();
  const own = await cloud.signUp("face@x.co");
  const { event } = (await own("POST", "/events", { name: "Face", duties: ["backdrop", "roam"] })).data;
  const path = `/events/${event.id}`;
  const shoot = async (duty: string): Promise<string> => {
    const form = new FormData();
    form.append("file", new File([JPEG], "a.jpg", { type: "image/jpeg" }));
    form.append("duty", duty);
    return (await own("POST", `${path}/photos`, form)).data.photo.id;
  };
  const rows = (table: string) => (cloud.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE event_id = ?`).get(event.id) as { n: number }).n;
  const search = (faces: string[], more = {}) => cloud.call("POST", `/public/faces/${event.id}`, { faces, ...more });
  const uuid = (id: string) => (cloud.sqlite.prepare("SELECT uuid FROM strips WHERE id = ?").get(`str-${id}`) as { uuid: string } | undefined)?.uuid;
  const album = async () => JSON.parse(new TextDecoder().decode(await (await cloud.env.R2.get(`albums/${event.id}.json`))!.arrayBuffer()));
  return { cloud, own, event, path, shoot, rows, search, uuid, album };
}

test("a face keeps its likeness when it is packed, and rubbish is refused", () => {
  assert.ok(like(readFace(ann)!, readFace(annAgain)!) > 0.6);
  assert.ok(Math.abs(like(readFace(ann)!, readFace(bob)!)) < 0.05);
  const real = Array.from({ length: SIZE }, (_, i) => Math.sin(i * 1.7));
  const l = Math.hypot(...real);
  assert.ok(like(readFace(packFace(real))!, real.map((x) => x / l)) > 0.999);
  for (const bad of [null, "", "abc", ann.slice(1), 5]) assert.equal(readFace(bad), null);
});

test("a photo is in one group only, and the second look adds only what is clear enough", () => {
  const r = sortHits([{ uuid: "a", score: 0.5 }, { uuid: "b", score: 0.38 }, { uuid: "c", score: 0.9 }], [{ uuid: "a", score: 0.9 }, { uuid: "d", score: 0.47 }, { uuid: "e", score: 0.4 }]);
  assert.deepEqual(r, { sure: ["c", "a"], maybe: ["d", "b"] });
});

test("the search is off until the owner says guests will be told, and off again deletes every number", async () => {
  const p = await party();
  assert.equal((await p.search([ann])).status, 404);
  assert.equal((await p.own("PUT", `${p.path}/faces`, { on: true })).status, 400, "not without telling guests");
  assert.equal((await p.album()).faces, undefined);
  assert.equal((await p.own("PUT", `${p.path}/faces`, { on: true, told: true })).status, 200);
  assert.equal((await p.album()).faces, true);
  const id = await p.shoot("backdrop");
  assert.deepEqual((await p.own("GET", `${p.path}/faces`)).data.todo.map((x: any) => x.id), [id]);
  assert.equal((await p.own("GET", `${p.path}/faces?older=60`)).data.todo.length, 0, "a phone leaves new photos to the computer");
  await p.own("POST", `${p.path}/faces`, { items: [{ id, faces: [ann, bob] }, { id: "ph-other", faces: [ann] }] });
  const d = (await p.own("GET", `${p.path}/faces`)).data;
  assert.deepEqual([d.todo.length, d.done, d.total, p.rows("photo_faces")], [0, 1, 1, 1]);
  assert.deepEqual((await p.search([annAgain])).data.hits.map((h: any) => h.uuid), [p.uuid(id)]);
  assert.deepEqual((await p.search([cat])).data.hits, []);
  await p.own("PUT", `${p.path}/faces`, { on: false });
  assert.deepEqual([p.rows("photo_faces"), (await p.search([ann])).status, (await p.album()).faces], [0, 404, undefined]);
  assert.equal((await p.own("POST", `${p.path}/faces`, { items: [{ id, faces: [ann] }] })).status, 409, "a late answer is not kept");
});

test("guests find only what they may see; a deleted photo takes its numbers with it", async () => {
  const p = await party();
  await p.own("PUT", `${p.path}/faces`, { on: true, told: true });
  const seen = await p.shoot("backdrop");
  const waiting = await p.shoot("roam");
  await p.own("POST", `${p.path}/faces`, { items: [seen, waiting].map((id) => ({ id, faces: [ann] })) });
  assert.deepEqual((await p.search([ann])).data.hits.map((h: any) => h.uuid), [p.uuid(seen)]);
  await p.own("DELETE", `/photos/${seen}`);
  assert.equal(p.rows("photo_faces"), 1);
  assert.deepEqual((await p.search([ann])).data.hits, []);
});

test("a guest who opts out is not found, in old photos or new ones, and others still are", async () => {
  const p = await party();
  await p.own("PUT", `${p.path}/faces`, { on: true, told: true });
  const one = await p.shoot("backdrop");
  await p.own("POST", `${p.path}/faces`, { items: [{ id: one, faces: [ann, bob] }] });
  assert.equal((await p.search([annAgain], { off: true })).status, 200);
  const two = await p.shoot("backdrop");
  await p.own("POST", `${p.path}/faces`, { items: [{ id: two, faces: [ann, bob] }] });
  assert.deepEqual((await p.search([ann])).data.hits, []);
  assert.equal((await p.search([bob])).data.hits.length, 2);
});

test("the numbers go by themselves a week after the event, and with the event", async () => {
  const p = await party();
  await p.own("PUT", `${p.path}/faces`, { on: true, told: true });
  const id = await p.shoot("backdrop");
  await p.own("POST", `${p.path}/faces`, { items: [{ id, faces: [ann] }] });
  const until = () => (p.cloud.sqlite.prepare("SELECT faces_until AS u, faces AS f FROM events WHERE id = ?").get(p.event.id) as { u: string; f: number });
  assert.ok(Date.parse(until().u) > Date.now() + 6.9 * 86400_000);
  p.cloud.sqlite.prepare("UPDATE events SET faces_until = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), p.event.id);
  assert.equal((await p.search([ann])).status, 404, "over at once, even before the clearing");
  await p.own("GET", "/events");
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual([p.rows("photo_faces"), until().f, (await p.album()).faces], [0, 2, undefined]);
  await p.own("PUT", `${p.path}/faces`, { on: true, told: true });
  await p.own("POST", `${p.path}/faces`, { items: [{ id, faces: [ann] }] });
  await p.own("DELETE", p.path);
  assert.equal(p.rows("photo_faces"), 0);
});

test("Signature does not have it, and strangers may not switch it or send faces", async () => {
  const p = await party();
  p.cloud.sqlite.prepare("UPDATE events SET plan = 'signature' WHERE id = ?").run(p.event.id);
  const no = await p.own("PUT", `${p.path}/faces`, { on: true, told: true });
  assert.deepEqual([no.status, no.data.code], [402, "PLAN"]);
  const other = await p.cloud.signUp("other@x.co");
  for (const m of ["PUT", "GET", "POST"]) assert.equal((await other(m, `${p.path}/faces`, m === "GET" ? undefined : { on: true, told: true, items: [] })).status, 404);
  assert.equal((await p.cloud.call("GET", `${p.path}/faces`)).status, 401);
});
