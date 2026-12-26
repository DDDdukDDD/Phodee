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

test("people who step in quickly each get their own card", () => {
  const two = [shot("a", 1), shot("b", 2), shot("c", 3), shot("x", 12), shot("y", 13), shot("z", 14)];
  assert.equal(ids(nextSet(two, T, 3)), "abc");
  assert.equal(ids(nextSet(two.map((p, i) => ({ ...p, made: i < 3 })), T + 3000, 3)), "xyz");
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 6), shot("c", 11)], T, 1)), "a");
});

test("a shot too many is not put on the next people's card", () => {
  const left = [shot("c", 8, true), shot("d", 12), shot("x", 90), shot("y", 95)];
  assert.equal(ids(nextSet(left.slice(0, 2), T + 8000, 3)), "d");
  assert.equal(ids(nextSet(left, T + 8000, 3)), "xy");
});

test("a set is closed as soon as it is full", () => {
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 4), shot("c", 8), shot("d", 12)], T, 3)), "abc");
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 4), shot("c", 8), shot("x", 90), shot("y", 95)], T, 3)), "abc");
});

test("too few photos wait for the ones that follow", () => {
  assert.equal(ids(nextSet([shot("a", 1), shot("b", 60), shot("c", 64)], T, 3)), "abc");
});
