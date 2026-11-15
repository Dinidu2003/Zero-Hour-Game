/*
 * Tests for puzzle storage and answer checking. The Fish API client is
 * replaced with a fake, so no network is used. fish = 7, chest = 4.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fishApi = require("../src/services/FishApiClient");
const puzzleService = require("../src/services/PuzzleService");

fishApi.fetchPuzzle = async () => ({
  fish: 7,
  chest: 4,
  image: Buffer.from("fake-image"),
  contentType: "image/png"
});

const wire = { id: "wire", timeLimitSec: 30, correctAnswer: ({ fish }) => fish % 3 };
const keypad = { id: "keypad", timeLimitSec: 30, correctAnswer: ({ fish, chest }) => fish + chest };

test("the puzzle type turns the API values into the stored answer", async () => {
  const a = await puzzleService.createPuzzle(wire);
  assert.equal(puzzleService.checkAnswer(a.puzzleId, 1).correct, true); // 7 % 3

  const b = await puzzleService.createPuzzle(keypad);
  assert.equal(puzzleService.checkAnswer(b.puzzleId, 11).correct, true); // 7 + 4
});

test("a puzzle can only be attempted once", async () => {
  const { puzzleId } = await puzzleService.createPuzzle(wire);
  assert.equal(puzzleService.checkAnswer(puzzleId, 0).correct, false);
  assert.equal(puzzleService.checkAnswer(puzzleId, 1).found, false);
});

test("the clock starts at the first image serve, and not again", async () => {
  const { puzzleId } = await puzzleService.createPuzzle(wire);
  assert.equal(puzzleService.getTiming(puzzleId).startedAt, null);

  puzzleService.getImage(puzzleId);
  const first = puzzleService.getTiming(puzzleId).startedAt;
  assert.ok(first > 0);

  puzzleService.getImage(puzzleId); // a refresh must not restart the clock
  assert.equal(puzzleService.getTiming(puzzleId).startedAt, first);
});