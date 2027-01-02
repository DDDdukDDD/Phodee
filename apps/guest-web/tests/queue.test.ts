import assert from "node:assert/strict";
import { test } from "node:test";
import { makeQueue, type QueueState } from "../src/studio/queue.ts";
import { readTaken } from "../src/studio/taken.ts";

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5));
  assert.ok(ok(), "took too long");
};

test("the line drops in the middle: every photo still arrives, each once", async () => {
  const got: number[] = [];
  let s!: QueueState;
  let down = false;
  const seen = new Set<string>();
  const q = makeQueue<number>({
    send: async (n) => {
      await new Promise((r) => setTimeout(r, 1));
      if (down) throw new Error("offline");
      got.push(n);
      if (got.length === 40) {
        down = true;
        setTimeout(() => (down = false), 40);
      }
      return "ok";
    },
    onChange: (x) => ((s = x), seen.add(x.state)),
    wait: () => 10,
  });
  q.add(Array.from({ length: 100 }, (_, i) => i));
  await until(() => s.state === "done");
  assert.deepEqual([...got].sort((a, b) => a - b), Array.from({ length: 100 }, (_, i) => i));
  assert.ok(seen.has("offline"));
  assert.equal(s.sent, 100);
});

test("stop holds the rest, carry on finishes; broken files are kept apart and can be tried again", async () => {
  let s!: QueueState;
  let fixed = false;
  const q = makeQueue<number>({
    send: async (n) => (await new Promise((r) => setTimeout(r, 2)), n % 10 === 9 && !fixed ? "bad" : "ok"),
    onChange: (x) => (s = x),
  });
  q.add(Array.from({ length: 30 }, (_, i) => i));
  q.stop();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(s.state, "stopped");
  assert.ok(s.sent <= 3);
  q.add([100]);
  assert.equal(s.state, "stopped", "adding more does not start it again");
  q.carryOn();
  await until(() => s.state === "done");
  assert.deepEqual([s.sent, s.bad, s.total], [28, 3, 31]);
  fixed = true;
  q.retryBad();
  await until(() => s.state === "done");
  assert.deepEqual([s.sent, s.bad], [31, 0]);
});

test("a full event stops the queue without losing the photo it refused", async () => {
  let s!: QueueState;
  let room = 5;
  const q = makeQueue<number>({ lanes: 1, send: async () => (room-- > 0 ? "ok" : "full"), onChange: (x) => (s = x) });
  q.add([1, 2, 3, 4, 5, 6, 7]);
  await until(() => s.state === "full");
  assert.equal(s.sent, 5);
  room = 10;
  q.carryOn();
  await until(() => s.state === "done");
  assert.equal(s.sent, 7);
});

test("the time a photo was taken is read from the file", () => {
  const t = readTaken("xx2027:01:09 21:10:00\0junk2027:01:09 18:04:55\0");
  assert.equal(new Date(t).getHours(), 18);
  assert.equal(readTaken("nothing here"), "");
});
