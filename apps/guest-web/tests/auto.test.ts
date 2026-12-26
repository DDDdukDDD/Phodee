import assert from "node:assert/strict";
import { test } from "node:test";
import { nextSet } from "../src/studio/auto";

const shot = (id: string, second: number, made = false) => ({ id, made, createdAt: new Date(1_800_000_000_000 + second * 1000).toISOString() });
const T = 1_800_000_000_000;
const ids = (list: { id: string }[]) => list.map((p) => p.id).join("");

test("automatic cards take only new photos, in the order they were taken", () => {
  assert.equal(ids(nextSet([shot("c", 12), shot("b", 10), shot("a", 8), shot("old", -5)], T, 3)), "abc");
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 2)], T, 3)), "ab");
  assert.equal(ids(nextSet([shot("a", 1, true), shot("b", 2)], T, 1)), "b");
});

test("a retake replaces the first try, and the next guests are left for the next card", () => {
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 4), shot("c", 8), shot("d", 12)], T, 3)), "bcd");
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 4), shot("c", 8), shot("x", 90), shot("y", 95)], T, 3)), "abc");
});

test("too few photos wait for the ones that follow", () => {
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 60), shot("c", 64)], T, 3)), "abc");
});
