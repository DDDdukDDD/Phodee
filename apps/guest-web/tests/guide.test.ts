import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const src = path.join(import.meta.dirname, "../src");
const read = (f: string) => fs.readFileSync(path.join(src, f), "utf8");

test("every button the manual names is still on the screen, and every picture is there", () => {
  const skip = new Set(["Guide.tsx", "ManualPage.tsx", "StartPage.tsx", "tips.ts", "Setup.tsx"]);
  const files = (fs.readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !skip.has(path.basename(f)));
  // A name may be split by a tag in the middle of it.
  const screens = files.map(read).join("\n").replace(/<\/?span[^>]*>/g, "");
  const pages = read("Guide.tsx") + read("studio/flow/tips.ts");
  const names = [...new Set([...pages.matchAll(/“([^”]+)”/g)].map((m) => m[1]))].filter((n) => n.trim());
  assert.ok(names.length > 15);
  // The number in this one follows the card.
  assert.deepEqual(names.filter((n) => !screens.includes(n.replace("เลือก 3 รูปล่าสุด", "รูปล่าสุด"))), []);
  for (const [, pic] of pages.matchAll(/pic: "(\w+)"/g)) assert.ok(fs.existsSync(path.join(src, `../public/manual/new/${pic}.webp`)), pic);
});

test("the Studio starts white with blue, and keeps any colours somebody picked", async () => {
  const { readLook } = await import("../src/studio/flow/look");
  const start = { bg: "light", btn: "blue" };
  for (const none of [null, "", "{broken", "null", '{"bg":"dark","btn":""}']) assert.deepEqual(readLook(none), start);
  assert.deepEqual(readLook('{"bg":"dark","btn":"","v":2}'), { bg: "dark", btn: "" });
  assert.deepEqual(readLook('{"bg":"dark","btn":"wine"}'), { bg: "dark", btn: "wine" });
  assert.deepEqual(readLook('{"bg":"light","btn":""}'), { bg: "light", btn: "" });
});
