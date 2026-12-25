import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { onRequest } from "../functions/index.ts";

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
