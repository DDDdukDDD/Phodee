import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { onRequest } from "../functions/index.ts";
import { onRequest as card } from "../functions/p/[id].ts";
import { localCloud, stripForm } from "./cloud-env.ts";

const file = new URL("../index.html", import.meta.url);
const serve = (res: Response) => onRequest({ next: async () => res });

test("the home link has a preview, and the page guests share does not", async () => {
  const html = fs.readFileSync(file, "utf8");
  assert.equal(html.includes("og:"), false, "index.html is also every guest's page");
  const res = await serve(new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "content-length": "9", etag: "x" } }));
  const out = await res.text();
  assert.match(out, /og:image" content="https:\/\/www\.phodee\.com\/landing\/share\.jpg"/);
  assert.match(out, /<title>Phodee · เก็บทุกโมเมนต์ดีๆ เป็นภาพแห่งความทรงจำ<\/title>/);
  assert.ok(out.includes('<div id="root"></div>'));
  assert.equal(res.headers.get("content-length"), null);
  assert.ok(fs.existsSync(new URL("../public/landing/share.jpg", import.meta.url)));
});

test("an unchanged or failed page passes through as it is", async () => {
  assert.equal((await serve(new Response(null, { status: 304 }))).status, 304);
  assert.equal((await serve(new Response("busy", { status: 503 }))).status, 503);
});

test("a card's link previews that card, never counts as opened, and says nothing once the card is gone", async () => {
  const c = localCloud();
  c.env.R2_PUBLIC_URL = "https://img.example.com";
  const me = await c.signUp("preview@example.com");
  await me("PATCH", `/events/${me.event.id}`, { name: 'มิ้นท์ "&" $& <b>', title: 'มิ้นท์ "&" $& <b>' });
  const made = await me("POST", `/events/${me.event.id}/strips`, stripForm({ uuid: "abcd1234-ef56", templateId: "arch-strip" }));
  assert.equal(made.status, 201);
  const html = fs.readFileSync(file, "utf8");
  const open = (id: string, env: any = c.env) =>
    card({ env, params: { id }, request: new Request(`https://www.phodee.com/p/${id}`), next: async () => new Response(html, { headers: { "content-type": "text/html" } }) });
  const res = await open("abcd1234-ef56");
  const out = await res.text();
  assert.match(out, /og:image" content="https:\/\/img\.example\.com\/strips\/abcd1234-ef56\.jpg"/);
  assert.ok(out.includes('og:title" content="มิ้นท์ &quot;&amp;&quot; $&amp; &lt;b&gt;"'));
  assert.equal(res.headers.get("x-robots-tag"), "noindex");
  assert.equal((await me("GET", `/events/${me.event.id}/strips`)).data.strips[0].scans, 0);
  assert.equal(await (await open("nobody00")).text(), html);
  assert.equal(await (await open("abcd1234-ef56", {})).text(), html);
  c.sqlite.prepare(`UPDATE events SET expires_at = '2020-01-01T00:00:00.000Z'`).run();
  assert.equal(await (await open("abcd1234-ef56")).text(), html);
});
