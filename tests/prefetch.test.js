/*
 * Tests for the puzzle prefetch buffer. The Fish API client is replaced
 * with a fake, so no network is used.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const config = require("../src/config");
const fishApi = require("../src/services/FishApiClient");
const puzzleService = require("../src/services/PuzzleService");

let delayMs = 0;
let calls = 0;
fishApi.fetchPuzzle = async () => {
  calls += 1;
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return { fish: 2, chest: 7, image: Buffer.from("fake-image"), contentType: "image/png" };
};

const cipher = { id: "cipher", timeLimitSec: 30, correctAnswer: ({ chest }) => chest };
const keypad = { id: "keypad", timeLimitSec: 30, correctAnswer: ({ fish, chest }) => fish + chest };

test("warm-up fills the buffer, so issuing a puzzle does not wait for the API", async () => {
  puzzleService.warmUp();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(calls, config.PREFETCH_SIZE);

  delayMs = 400; // from now on the "external API" is slow
  const started = Date.now();
  const { puzzleId } = await puzzleService.createPuzzle(cipher);
  const elapsed = Date.now() - started;

  assert.ok(puzzleId);
  assert.ok(elapsed < 150, `expected an instant puzzle, took ${elapsed} ms`);
});

test("a prefetched puzzle still gets its answer from the puzzle type", async () => {
  const a = await puzzleService.createPuzzle(cipher);
  assert.equal(puzzleService.checkAnswer(a.puzzleId, 7).correct, true);

  const b = await puzzleService.createPuzzle(keypad);
  assert.equal(puzzleService.checkAnswer(b.puzzleId, 9).correct, true);
});