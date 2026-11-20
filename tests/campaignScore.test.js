/*
 * Tests for the campaign rating.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { rating } = require("../src/services/CampaignScore");

test("all three-star sectors give a three-star campaign", () => {
  assert.equal(rating([3, 3, 3, 3]), 3);
  assert.equal(rating([3, 3, 2, 2]), 3); // average 2.5
});

test("a mixed campaign gives two stars", () => {
  assert.equal(rating([3, 2, 2, 1]), 2); // average 2.0
});

test("a narrow campaign gives one star", () => {
  assert.equal(rating([1, 1, 1, 1]), 1);
  assert.equal(rating([2, 1, 1, 1]), 1); // average 1.25
});
