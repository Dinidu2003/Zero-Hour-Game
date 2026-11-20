/*
 * Tests for rank progress and the campaign profile.
 * Written with Claude assistance; reviewed by me.
 */

process.env.DB_PATH = ":memory:";
process.env.BCRYPT_ROUNDS = "4";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { getProfile, rankFor, rankProgress } = require("../src/services/ProfileService");
const users = require("../src/repositories/userRepository");

test("a new player is a Rookie, 0% towards Sapper", () => {
  const p = rankProgress(0);
  assert.equal(p.current, "Rookie");
  assert.equal(p.next, "Sapper");
  assert.equal(p.target, 1);
  assert.equal(p.percent, 0);
});

test("progress is a percentage of the gap between two ranks", () => {
  // Sapper starts at 1 completed, Defuser at 3: 2 completed is halfway.
  assert.equal(rankProgress(2).percent, 50);
  assert.equal(rankFor(2), "Sapper");
});

test("the top rank has no next rank and a full bar", () => {
  const p = rankProgress(25);
  assert.equal(p.current, "Ace");
  assert.equal(p.next, null);
  assert.equal(p.percent, 100);
});

test("a new player's profile has no campaigns yet", () => {
  const user = users.create("profileuser", "not-a-real-hash");
  const profile = getProfile(user.id, "profileuser");
  assert.equal(profile.rank, "Rookie");
  assert.equal(profile.stats.played, 0);
  assert.equal(profile.stats.bestStars, 0);
});