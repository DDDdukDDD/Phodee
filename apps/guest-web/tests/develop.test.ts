import assert from "node:assert/strict";
import { test } from "node:test";
import { bake, cleanEdit, colourOf, type Edit, frame, isPlain, look, LUT_BYTES, N, openTable, packTable, paint, PLAIN, readCube, sharpen } from "../src/lib/develop.ts";
import { JPEG, localCloud, photoForm } from "./cloud-env.ts";

const edit = (e: Partial<Edit>): Edit => ({ ...PLAIN, ...e });
const one = (e: Partial<Edit>, rgb: number[], lut: Float32Array | null = null) => {
  const d = new Uint8ClampedArray([...rgb, 255]);
  paint(d, bake(edit(e), lut));
  return [...d.slice(0, 3)];
};
const grey = (v: number) => [v, v, v];

test("a plain edit changes no colour by more than a hair", () => {
  for (const c of [[0, 0, 0], [255, 255, 255], [12, 200, 90], [240, 190, 170], [3, 7, 250]]) one({}, c).forEach((v, i) => assert.ok(Math.abs(v - c[i]) <= 1, `${c} → ${one({}, c)}`));
});

test("the sliders do what they say, and never fold dark over light", () => {
  assert.ok(one({ exposure: 1 }, grey(100))[0] > 130);
  assert.ok(one({ exposure: -1 }, grey(100))[0] < 80);
  assert.deepEqual(one({ exposure: 2 }, grey(255)), grey(255));
  assert.ok(one({ exposure: 1 }, grey(235))[0] < 255, "bright parts roll off instead of cutting");
  const hi = one({ highlights: -100 }, grey(215))[0];
  assert.ok(hi < 200 && Math.abs(one({ highlights: -100 }, grey(60))[0] - 60) < 8);
  const lo = one({ shadows: 100 }, grey(50))[0];
  assert.ok(lo > 72 && Math.abs(one({ shadows: 100 }, grey(220))[0] - 220) < 8);
  const [r, , b] = one({ temp: 60 }, grey(128));
  assert.ok(r > 138 && b < 112);
  assert.ok(Math.abs(one({ temp: 60 }, grey(128)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0) - 128) < 5, "white balance keeps the brightness");
  const s = one({ saturation: -100 }, [200, 80, 40]);
  assert.ok(Math.max(...s) - Math.min(...s) <= 2);
  for (const e of [{ highlights: 100 }, { highlights: -100 }, { shadows: 100 }, { shadows: -100 }, { contrast: 100 }, { contrast: -100 }, { exposure: 2 }, { exposure: -2 }, { exposure: 2, shadows: 100, highlights: -100, contrast: 100 }]) {
    let was = -1;
    for (let v = 0; v <= 255; v++) {
      const now = one(e, grey(v))[0];
      assert.ok(now >= was - 1, `${JSON.stringify(e)} at ${v}`);
      was = now;
    }
  }
});

test("a .cube file is read, mixed by strength, and kept without loss", () => {
  const rows = [];
  for (let b = 0; b < 2; b++) for (let g = 0; g < 2; g++) for (let r = 0; r < 2; r++) rows.push(`${b} ${g} ${r}`);
  const { name, table } = readCube(`# made by hand\nTITLE "Swap"\nLUT_3D_SIZE 2\n${rows.join("\n")}\n`);
  assert.equal(name, "Swap");
  one({ lut: "x" }, [200, 90, 20], table).forEach((v, i) => assert.ok(Math.abs(v - [20, 90, 200][i]) <= 1));
  one({ lut: "x", strength: 50 }, [200, 90, 20], table).forEach((v, i) => assert.ok(Math.abs(v - [110, 90, 110][i]) <= 2));
  const packed = packTable(table);
  assert.equal(packed.byteLength, LUT_BYTES);
  const back = openTable(packed.buffer as ArrayBuffer);
  assert.ok(back.every((v, i) => Math.abs(v - table[i]) < 1e-4));
  const flat = readCube("LUT_1D_SIZE 3\n0 0 0\n0.25 0.5 0.75\n1 1 1").table;
  const out = [0, 0, 0];
  look(flat, 0.5, 0.5, 0.5, out);
  [0.25, 0.5, 0.75].forEach((v, i) => assert.ok(Math.abs(out[i] - v) < 0.01));
  for (const bad of ["", "hello", "LUT_3D_SIZE 33\n0 0 0", "LUT_3D_SIZE 2\n" + "0 x 0\n".repeat(8)]) assert.throws(() => readCube(bad), /\.cube/);
  assert.equal(table.length, N ** 3 * 3);
});

test("straightening, turning and cropping never show an empty corner", () => {
  for (const [w, h] of [[2400, 1600], [1600, 2400], [1000, 1000]])
    for (const angle of [-15, -3, 0, 7, 15])
      for (const turn of [0, 1] as const)
        for (const ratio of [0, 1, 0.8, 1.5, 16 / 9])
          for (const [zoom, x, y] of [[1, 1, -1], [2.5, -1, 1], [1.3, 1, 1]]) {
            const f = frame(w, h, edit({ angle, turn, ratio, zoom, x, y }));
            assert.ok(Math.abs(f.fw / f.fh - (ratio || f.W / f.H)) < 1e-6);
            for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              // A corner of the frame, seen from the photo.
              const [px, py] = [(sx * f.fw) / 2, (sy * f.fh) / 2];
              const X = px * Math.cos(f.rad) + py * Math.sin(f.rad) + f.cx;
              const Y = -px * Math.sin(f.rad) + py * Math.cos(f.rad) + f.cy;
              assert.ok(Math.abs(X) <= f.W / 2 + 0.01 && Math.abs(Y) <= f.H / 2 + 0.01, JSON.stringify({ w, h, angle, turn, ratio, zoom, x, y }));
            }
          }
  assert.equal(frame(2400, 1600, PLAIN).fw, 2400);
});

test("sharpening adds contrast to an edge and leaves flat parts alone", () => {
  const w = 8;
  const d = new Uint8ClampedArray(w * w * 4).map((_, i) => (i % 4 === 3 ? 255 : ((i >> 2) % w) < 4 ? 90 : 160));
  sharpen(d, w, w, 80);
  const at = (x: number) => d[(3 * w + x) * 4];
  assert.ok(at(3) < 90 && at(4) > 160);
  assert.equal(at(1), 90);
});

test("whatever comes in becomes a safe edit", () => {
  const e = cleanEdit({ tone: "<b>", lut: "../x", exposure: 99, contrast: NaN, turn: -1, ratio: 50, zoom: 0, evil: 1 });
  assert.deepEqual(e, { ...PLAIN, exposure: 2, turn: 3 });
  assert.ok(isPlain(cleanEdit(null)) && !isPlain(e));
  assert.deepEqual(colourOf(edit({ angle: 4, zoom: 2, temp: 9 })), edit({ temp: 9 }));
});

const jpeg = (n: number) => new File([JPEG, new Uint8Array(n)], "a.jpg", { type: "image/jpeg" });
for (const oldSchema of [false, true])
  test(`a developed photo keeps its original, and guests get the new one (${oldSchema ? "old" : "new"} database)`, async () => {
    const cloud = localCloud({ oldSchema });
    const own = await cloud.signUp("a@x.co");
    const event = (await own("POST", "/events", { name: "A", kind: "wedding", duties: ["backdrop", "roam"] })).data.event;
    const base = `/events/${event.id}`;
    const secret = () => [...(cloud.secret ?? cloud.open).files.keys()].filter((k) => k.startsWith("private/events/"));
    const album = () => JSON.parse(cloud.open.files.get(`albums/${event.id}.new.json`)!.bytes.toString());
    const list = async () => (await own("GET", `${base}/photos`)).data.photos;
    const form = (parts: Record<string, string | File>) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(parts)) fd.append(k, v);
      return fd;
    };
    // A look for the event, kept clean and per duty.
    const looks = (await own("PATCH", base, { looks: { backdrop: { tone: "warm", exposure: 9 }, booth: { tone: "bw" } } })).data.event.looks;
    assert.deepEqual(Object.keys(looks), ["backdrop"]);
    assert.equal(looks.backdrop.exposure, 2);
    assert.deepEqual(Object.keys((await own("PATCH", base, { looks: { roam: { tone: "bw" } } })).data.event.looks), ["backdrop", "roam"]);
    assert.deepEqual(Object.keys((await own("PATCH", base, { looks: { roam: null } })).data.event.looks), ["backdrop"]);

    // Arrives developed: guests have it before the original is in.
    const up = photoForm("");
    up.append("duty", "backdrop");
    up.append("edit", JSON.stringify(looks.backdrop));
    const id = (await own("POST", `${base}/photos`, up)).data.photo.id;
    assert.match(album().items[0].stripUrl, /\.jpg\?e=[a-f0-9]{8}$/);
    let p = (await list())[0];
    assert.equal(p.rawUrl, null);
    assert.equal((await own("POST", `/photos/${id}/edit`, form({ edit: "", thumb: jpeg(5) }))).data.code, "RAW_LATE");
    assert.equal((await own("POST", `/photos/${id}/original`, form({ file: jpeg(77) }))).status, 200);
    assert.equal((await own("POST", `/photos/${id}/original`, form({ file: jpeg(99) }))).status, 200, "twice is harmless");
    p = (await list())[0];
    assert.match(p.rawUrl, new RegExp(`/${id}\\.jpg$`));
    assert.equal(secret().length, 3);

    // Developed again: same guest link, new address, old copy gone.
    const was = album().items[0];
    const res = await own("POST", `/photos/${id}/edit`, form({ edit: JSON.stringify({ tone: "bw" }), file: jpeg(200), thumb: jpeg(9), width: "3", height: "2" }));
    assert.equal(res.status, 200);
    const now = album().items[0];
    assert.equal(now.uuid, was.uuid);
    assert.notEqual(now.stripUrl, was.stripUrl);
    assert.equal(cloud.open.files.get(`strips/${now.uuid}.jpg`)!.bytes.length, JPEG.length + 200);
    assert.equal(secret().length, 3);
    assert.equal((await list())[0].edit.tone, "bw");

    // Back to how it was taken.
    assert.equal((await own("POST", `/photos/${id}/edit`, form({ edit: "", thumb: jpeg(9) }))).status, 200);
    p = (await list())[0];
    assert.equal(p.edit, undefined);
    assert.equal(cloud.open.files.get(`strips/${now.uuid}.jpg`)!.bytes.length, JPEG.length + 77);
    assert.ok(!album().items[0].stripUrl.includes("?"));
    assert.equal(secret().length, 2);

    // A team photographer may develop their own duty's photos only, and nobody else's studio may.
    const { code } = (await own("POST", `${base}/crew`, { duty: "roam" })).data;
    const joined = await cloud.call("POST", `/public/crew/${code}`, { name: "B" });
    const tried = await cloud.call("POST", `/photos/${id}/edit`, form({ edit: "", thumb: jpeg(9) }), joined.cookie);
    assert.equal(tried.status, 404);
    const other = await cloud.signUp("b@x.co");
    assert.equal((await other("POST", `/photos/${id}/edit`, form({ edit: "", thumb: jpeg(9) }))).status, 404);

    // Look files: the studio's own, and not taken away while an event uses one.
    const lut = (await own("POST", "/luts", form({ name: "Film", table: new File([new Uint8Array(LUT_BYTES)], "t") }))).data.lut;
    assert.equal((await own("POST", "/luts", form({ name: "x", table: new File([new Uint8Array(9)], "t") }))).status, 400);
    assert.equal((await cloud.call("GET", `/luts/${lut.id}`, undefined, joined.cookie)).status, 200);
    assert.equal((await cloud.call("POST", "/luts", form({ name: "x" }), joined.cookie)).status, 403);
    assert.equal((await other("GET", `/luts/${lut.id}`)).status, 404);
    await own("PATCH", base, { looks: { roam: { lut: lut.id } } });
    assert.equal((await own("DELETE", `/luts/${lut.id}`)).status, 409);
    await own("PATCH", base, { looks: { roam: null } });
    assert.equal((await own("DELETE", `/luts/${lut.id}`)).status, 200);

    // Deleting takes the original along.
    await own("POST", `/photos/${id}/edit`, form({ edit: JSON.stringify({ tone: "bw" }), file: jpeg(2), thumb: jpeg(9) }));
    assert.equal(secret().length, 3);
    await own("DELETE", `/photos/${id}`);
    assert.equal(secret().length, 0);
  });

test("in a big event a new photo is in the small file at once, without rewriting the long list", async () => {
  const cloud = localCloud();
  const own = await cloud.signUp("a@x.co");
  const event = (await own("POST", "/events", { name: "A", kind: "wedding", duties: ["backdrop"] })).data.event;
  const send = async () => {
    const fd = photoForm("");
    fd.append("duty", "backdrop");
    return (await own("POST", `/events/${event.id}/photos`, fd)).data.photo.id;
  };
  await send();
  const add = cloud.sqlite.prepare(`INSERT INTO strips (id, uuid, event_id, template_id, folder, strip_r2_key, meta_r2_key, created_at) VALUES (?, ?, ?, 'plain', '', 'k', 'm', '2020-01-01')`);
  for (let i = 0; i < 205; i++) add.run(`str-ph-x${i}`, `u${i}`, event.id);
  const read = (k: string) => JSON.parse(cloud.open.files.get(`albums/${event.id}${k}.json`)!.bytes.toString());
  const before = read("");
  await send();
  assert.equal(read("").version, before.version, "the long list waits");
  assert.equal(read(".new").items.length, 24);
  const uuid = (cloud.sqlite.prepare(`SELECT uuid FROM strips WHERE id LIKE 'str-ph-%' ORDER BY created_at DESC LIMIT 1`).get() as any).uuid;
  assert.equal(read(".new").items[0].uuid, uuid);
});
