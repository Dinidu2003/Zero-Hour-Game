/*
 * Tests for the campaign rules. The puzzle service and the weather client
 * are replaced with fakes (the correct answer is always 1), so no network
 * is used.
 * Written with Claude assistance; reviewed by me.
 */

process.env.DB_PATH = ":memory:";
process.env.BCRYPT_ROUNDS = "4";

const { test } = require("node:test");
const assert = require("node:assert/strict");

const puzzleService = require("../src/services/PuzzleService");
let counter = 0;
puzzleService.createPuzzle = async () => ({ puzzleId: `fake-${counter++}` });
puzzleService.checkAnswer = (id, answer) => ({ found: true, correct: answer === 1 });
puzzleService.exists = () => true;
puzzleService.getTiming = () => ({ startedAt: Date.now(), limitMs: 30000 });
puzzleService.discard = () => {};

const weatherClient = require("../src/services/WeatherClient");
weatherClient.fetchCurrent = async () => ({
  temperature: 15, wind: 5, precipitation: 0, isDay: true
});

const campaignService = require("../src/services/CampaignService");
const missionService = require("../src/services/MissionService");
const campaignRepo = require("../src/repositories/campaignRepository");
const users = require("../src/repositories/userRepository");
const levels = require("../src/levels");

let nextUser = 0;
const newPlayer = () => users.create(`captain${nextUser++}`, "not-a-real-hash");

// Open a bomb's panel, then answer it.
async function cut(mission, bombId, answer) {
  await missionService.openBomb(mission, bombId);
  return missionService.defuse(mission, bombId, answer);
}

// Defuse every bomb of the mission's level, every module in order.
async function clearStage(mission) {
  for (const bomb of levels.get(mission.level).bombs) {
    for (let i = 0; i < bomb.modules.length; i++) await cut(mission, bomb.id, 1);
  }
}

test("a new campaign starts at sector 1 on level 1 with clear skies", async () => {
  const player = newPlayer();
  const { campaign, mission } = await campaignService.startCampaign(player.id);

  assert.equal(campaign.status, "active");
  assert.equal(mission.level, 1);
  assert.equal(mission.stage, 1);

  const state = campaignService.toPublic(mission);
  assert.equal(state.campaign.climate, "normal");
  assert.equal(state.campaign.totalStages, 4);
  assert.deepEqual(state.conditions.effects, []);
});

test("clearing a sector unlocks the next one: new climate, carried battery", async () => {
  const player = newPlayer();
  const { mission } = await campaignService.startCampaign(player.id);

  await cut(mission, "A", 2); // two mistakes: battery 100 -> 60
  await cut(mission, "A", 2);
  await clearStage(mission);
  assert.equal(mission.status, "completed");
  assert.equal(campaignService.toPublic(mission).campaign.status, "active");

  const next = await campaignService.nextStage(player.id);
  assert.equal(next.mission.level, 2);
  assert.equal(next.mission.stage, 2);
  assert.equal(next.mission.battery, 90); // 60 + 30 recharge

  const state = campaignService.toPublic(next.mission);
  assert.equal(state.campaign.climate, "rainy");
  assert.ok(state.conditions.effects.some((e) => e.id === "rain"));
});

test("clearing all four sectors completes the campaign", async () => {
  const player = newPlayer();
  let { mission } = await campaignService.startCampaign(player.id);
  const levelsPlayed = [];

  for (let stage = 1; stage <= 4; stage++) {
    levelsPlayed.push(mission.level);
    await clearStage(mission);
    assert.equal(mission.status, "completed");
    if (stage < 4) {
      assert.equal(campaignService.toPublic(mission).campaign.status, "active");
      mission = (await campaignService.nextStage(player.id)).mission;
    }
  }
  assert.deepEqual(levelsPlayed, [1, 2, 3, 5]);

  const final = campaignService.toPublic(mission);
  assert.equal(final.campaign.status, "completed");
  assert.ok(final.campaign.score > 0);
  assert.ok(final.campaign.stars >= 1 && final.campaign.stars <= 3);

  assert.ok((await campaignService.nextStage(player.id)).rejected);

  const summary = campaignRepo.getSummary(player.id);
  assert.equal(summary.completed, 1);
  assert.equal(summary.played, 1);
  assert.ok(summary.bestScore > 0);
});

test("failing a sector fails the whole campaign", async () => {
  const player = newPlayer();
  const { mission } = await campaignService.startCampaign(player.id);
  for (let i = 0; i < 5; i++) await cut(mission, "A", 2); // battery runs out

  assert.equal(mission.status, "failed");
  assert.equal(campaignService.toPublic(mission).campaign.status, "failed");
  assert.ok((await campaignService.nextStage(player.id)).rejected);
});

test("the next sector cannot be started before the current one is clear", async () => {
  const player = newPlayer();
  await campaignService.startCampaign(player.id);
  assert.ok((await campaignService.nextStage(player.id)).rejected);
});

test("starting a new campaign abandons the old one", async () => {
  const player = newPlayer();
  const first = await campaignService.startCampaign(player.id);
  const second = await campaignService.startCampaign(player.id);

  assert.notEqual(first.campaign.id, second.campaign.id);
  assert.equal(campaignRepo.findLatestByUser(player.id).id, second.campaign.id);
  assert.equal(missionService.getCurrent(player.id).id, second.mission.id);
});