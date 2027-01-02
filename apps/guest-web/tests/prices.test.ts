import assert from "node:assert/strict";
import test from "node:test";
import { PACK, PRICE } from "../src/lib/prices.ts";
import { localCloud } from "./cloud-env.ts";
import { PLAIN } from "../src/lib/develop.ts";

test("a pack event costs what Signature costs", () => assert.equal(PRICE.pack / PACK, PRICE.signature));

test("own LUTs: free and Brand may use them, Signature may not, and one in use is never taken away", async () => {
  const cloud = localCloud();
  const own = await cloud.signUp("lut@x.co");
  const { event } = (await own("POST", "/events", { name: "LUT", duties: ["backdrop", "booth"] })).data;
  const path = `/events/${event.id}`;
  const plan = (p: string) => cloud.sqlite.prepare("UPDATE events SET plan = ? WHERE id = ?").run(p, event.id);
  const look = (id: string) => own("PATCH", path, { looks: { backdrop: { ...PLAIN, lut: `lut-${id.repeat(12)}` } } });
  const card = (id: string) => own("POST", `${path}/style`, { templateId: "postcard-signature", fine: { ...PLAIN, lut: `lut-${id.repeat(12)}` } });
  assert.equal((await look("a")).status, 200);
  plan("signature");
  assert.equal((await look("a")).status, 200, "already in use");
  const no = await look("b");
  assert.deepEqual([no.status, no.data.code], [402, "PLAN"]);
  assert.equal((await card("b")).status, 402);
  assert.equal((await own("PATCH", path, { looks: { backdrop: { ...PLAIN, tone: "golden" } } })).status, 200, "tones stay");
  for (const p of ["brand", "pack", "company"]) {
    plan(p);
    assert.equal((await look("b")).status, 200, p);
  }
});
