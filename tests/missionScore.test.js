/*
 * Tests for mission scoring and stars.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { result } = require("../src/services/MissionScore");

test("a fast, clean mission earns three stars", () => {
  const r = result({ remainingMs: 120000, limitMs: 120000, battery: 100, bombs: 2 });
  assert.equal(r.points, 1200); // 2x200 + 120x5 + 100x2
  assert.equal(r.stars, 3);
});

test("a middling mission earns two stars", () => {
  const r = result({ remainingMs: 48000, limitMs: 120000, battery: 60, bombs: 2 });
  assert.equal(r.points, 760); // 400 + 48x5 + 60x2
  assert.equal(r.stars, 2);
});

test("a narrow escape earns one star and negative time counts as zero", () => {
  const r = result({ remainingMs: -5000, limitMs: 120000, battery: 20, bombs: 2 });
  assert.equal(r.points, 440); // 400 + 0 + 20x2
  assert.equal(r.stars, 1);
});