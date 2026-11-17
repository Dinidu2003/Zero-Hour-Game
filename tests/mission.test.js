/*
 * Tests for the ZERO HOUR rules. The puzzle service is replaced with a
 * fake (the correct wire is always 1), so no network is used.
 */

process.env.DB_PATH = ":memory:";
process.env.BCRYPT_ROUNDS = "4";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const puzzleService = require("../src/services/PuzzleService");
let counter = 0;
let timing = () => ({ startedAt: Date.now(), limitMs: 30000 });
puzzleService.createPuzzle = async () => ({ puzzleId: `fake-${counter++}` });
puzzleService.checkAnswer = (id, answer) => ({ found: true, correct: answer === 1 });
puzzleService.exists = () => true;
puzzleService.getTiming = (id) => timing(id);
puzzleService.discard = () => {};

const missionService = require("../src/services/MissionService");
const users = require("../src/repositories/userRepository");
const { EVENTS, subscribe } = require("../src/events/eventBus");

let nextUser = 0;
function newMission() {
  const player = users.create(`bomber${nextUser++}`, "not-a-real-hash");
  return { player, mission: missionService.startMission(player.id, 1) };
}

// Open a bomb's panel, then cut a wire.
async function cut(mission, bombId, wire) {
  await missionService.openBomb(mission, bombId);
  return missionService.defuse(mission, bombId, wire);
}

test("a correct cut defuses the bomb and announces it", async () => {
  const seen = [];
  subscribe(EVENTS.BOMB_DEFUSED, (payload) => seen.push(payload));

  const { mission } = newMission();
  const result = await cut(mission, "A", 1);

  assert.equal(result.bombDefused, true);
  assert.deepEqual(mission.defused, ["A"]);
  assert.equal(mission.status, "active");
  assert.ok(seen.some((e) => e.missionId === mission.id && e.bomb === "A"));
});

test("a wrong cut costs 10 seconds and 20 battery", async () => {
  const { mission } = newMission();
  const result = await cut(mission, "A", 2);

  assert.equal(result.correct, false);
  assert.equal(mission.penaltyMs, 10000);
  assert.equal(mission.battery, 80);
  assert.equal(mission.status, "active");
});

test("defusing every bomb completes the mission with a score and stars", async () => {
  const { mission } = newMission();
  await cut(mission, "A", 1);
  await cut(mission, "B", 1);

  assert.equal(mission.status, "completed");
  assert.ok(mission.score > 0);
  assert.ok(mission.stars >= 1 && mission.stars <= 3);
});

test("five failed cuts drain the battery and fail the mission", async () => {
  const { mission } = newMission();
  for (let i = 0; i < 5; i++) await cut(mission, "A", 2);

  assert.equal(mission.battery, 0);
  assert.equal(mission.status, "failed");
});

test("running out of time fails the mission", () => {
  const { player, mission } = newMission();
  mission.startedAt = Date.now() - 10 * 60 * 1000;
  missionService.refresh(mission);

  assert.equal(mission.status, "failed");
  assert.equal(missionService.getCurrent(player.id).status, "failed");
});

test("a cut is rejected until the panel has been opened", () => {
  const { mission } = newMission();
  const result = missionService.defuse(mission, "A", 1);
  assert.ok(result.rejected);
  assert.deepEqual(mission.defused, []);
});

test("unknown and already defused bombs cannot be opened", async () => {
  const { mission } = newMission();
  assert.ok((await missionService.openBomb(mission, "Z")).rejected);

  await cut(mission, "A", 1);
  assert.ok((await missionService.openBomb(mission, "A")).rejected);
});

test("a finished mission rejects further actions", async () => {
  const { mission } = newMission();
  await cut(mission, "A", 1);
  await cut(mission, "B", 1);

  assert.ok((await missionService.openBomb(mission, "A")).rejected);
  assert.ok(missionService.defuse(mission, "A", 1).rejected);
});

test("progress is saved in the database", async () => {
  const { player, mission } = newMission();
  await cut(mission, "A", 1);
  await cut(mission, "B", 2);

  const reloaded = missionService.getCurrent(player.id);
  assert.deepEqual(reloaded.defused, ["A"]);
  assert.equal(reloaded.battery, 80);
  assert.equal(reloaded.penaltyMs, 10000);
});

test("a panel that ran out of time counts as a failed cut", async () => {
  const { mission } = newMission();
  const original = timing;
  timing = () => ({ startedAt: Date.now() - 60000, limitMs: 30000 });
  try {
    const result = await cut(mission, "A", 1); // 1 is correct, but too late
    assert.equal(result.timedOut, true);
    assert.equal(mission.battery, 80);
    assert.deepEqual(mission.defused, []);
  } finally {
    timing = original;
  }
});

const weatherRules = require("../src/services/WeatherRules");

test("cold weather makes a failed cut cost 30 battery", async () => {
  const cold = weatherRules.buildConditions(
    "Testcity",
    { temperature: -5, wind: 5, precipitation: 0, isDay: true },
    "live"
  );
  const player = users.create(`bomber${nextUser++}`, "not-a-real-hash");
  const mission = missionService.startMission(player.id, 1, cold);

  await cut(mission, "A", 2); // wrong wire
  assert.equal(mission.battery, 70);
  assert.equal(mission.penaltyMs, 10000);
});

test("the weather is saved with the mission and survives a reload", () => {
  const hot = weatherRules.buildConditions(
    "Testcity",
    { temperature: 35, wind: 5, precipitation: 0, isDay: true },
    "live"
  );
  const player = users.create(`bomber${nextUser++}`, "not-a-real-hash");
  missionService.startMission(player.id, 1, hot);

  const reloaded = missionService.getCurrent(player.id);
  assert.equal(reloaded.conditions.city, "Testcity");
  assert.equal(reloaded.conditions.modifiers.timePenaltySec, 15);
  assert.equal(missionService.toPublic(reloaded).conditions.source, "live");
});

test("level 2 is locked until level 1 is completed", async () => {
  const { player, mission } = newMission();
  assert.equal(missionService.isUnlocked(player.id, 2), false);
  assert.equal(missionService.startMission(player.id, 2), null);

  await cut(mission, "A", 1);
  await cut(mission, "B", 1);
  assert.equal(missionService.isUnlocked(player.id, 2), true);
  assert.ok(missionService.startMission(player.id, 2));
});

test("a bomb with two modules needs both before it is defused", async () => {
  const { player, mission } = newMission();
  await cut(mission, "A", 1);
  await cut(mission, "B", 1); // level 1 done

  const level2 = missionService.startMission(player.id, 2);
  const first = await cut(level2, "B", 1); // wire module
  assert.equal(first.stageCleared, true);
  assert.deepEqual(level2.defused, []);

  const second = await cut(level2, "B", 1); // keypad module
  assert.equal(second.bombDefused, true);
  assert.deepEqual(level2.defused, ["B"]);
});

test("a mission keeps the same random bomb positions after a reload", () => {
  const { player, mission } = newMission();
  const before = missionService.toPublic(mission).bombs.map((b) => [b.x, b.y]);
  const after = missionService.toPublic(missionService.getCurrent(player.id)).bombs.map((b) => [b.x, b.y]);
  assert.deepEqual(after, before);
});