import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { onRequest as card } from "../functions/p/[id].ts";
import { localCloud, stripForm } from "./cloud-env.ts";

const file = new URL("../index.html", import.meta.url);
const read = (name: string) => fs.readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");

test("the page every guest gets carries none of Phodee's own advert", () => {
  const html = fs.readFileSync(file, "utf8");
  assert.equal(html.includes("og:"), false, "index.html is also every guest's page");
  // What vite.config.ts looks for when it writes the public pages.
  for (const part of ['<html lang="th">', '<div id="root"></div>', '<meta name="description" content="', "</head>"]) assert.ok(html.includes(part), part);
  assert.ok(fs.existsSync(new URL("../public/landing/share.jpg", import.meta.url)));
});

test("every address the program answers is served, and no others", () => {
  const rules = read("_redirects").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(/\s+/));
  const served = (path: string) => rules.some(([from, , code]) => code === "200" && new RegExp(`^${from.replace("*", ".*")}$`).test(path));
  for (const path of ["/get", "/album", "/album/evt-1", "/p/abcd1234-ef56", "/studio", "/admin", "/join/0123456789abcdef", "/phone", "/start"]) assert.ok(served(path), path);
  for (const path of ["/", "/manual", "/nope", "/wp-login.php"]) assert.equal(served(path), false, path);
});

test("every page is sent with its safety headers, and private pages stay out of search", () => {
  const headers = read("_headers");
  const all = headers.slice(headers.indexOf("/*\n"), headers.indexOf("\n\n", headers.indexOf("/*\n")));
  for (const name of ["Content-Security-Policy", "Strict-Transport-Security", "X-Frame-Options", "Permissions-Policy"]) assert.ok(all.includes(`  ${name}: `), name);
  assert.match(all, /script-src 'self' 'wasm-unsafe-eval' https:\/\/static\.cloudflareinsights\.com;/, "no scripts written into a page");
  for (const path of ["/p/*", "/album/*", "/studio", "/join/*", "/phone", "/app"]) assert.ok(headers.includes(`\n${path}\n  X-Robots-Tag: noindex`), path);
  for (const [, at] of read("sitemap.xml").matchAll(/<loc>https:\/\/www\.phodee\.com(.*?)<\/loc>/g)) assert.equal(headers.includes(`\n${at}\n`), false, at);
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
