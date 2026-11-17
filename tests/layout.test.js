/*
 * Tests for random bomb placement.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const levels = require("../src/levels");
const { placeBombs } = require("../src/levels/layout");

test("the same seed always gives the same layout", () => {
  const level = levels.get(3);
  assert.deepEqual(placeBombs(level, 12345), placeBombs(level, 12345));
});

test("different seeds give different layouts", () => {
  const level = levels.get(3);
  const spots = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    spots.add(JSON.stringify(placeBombs(level, seed).map((b) => [b.x, b.y])));
  }
  assert.ok(spots.size > 10);
});

test("bombs are on floor, apart, away from the start, with ids and modules kept", () => {
  for (const level of levels.list()) {
    for (let seed = 1; seed <= 30; seed++) {
      const bombs = placeBombs(level, seed);
      assert.equal(bombs.length, level.bombs.length);
      const used = new Set();
      bombs.forEach((bomb, i) => {
        assert.equal(level.map[bomb.y][bomb.x], ".");
        assert.equal(bomb.id, level.bombs[i].id);
        assert.deepEqual(bomb.modules, level.bombs[i].modules);
        assert.ok(Math.hypot(bomb.x - level.start.x, bomb.y - level.start.y) >= 3);
        used.add(`${bomb.x},${bomb.y}`);
      });
      assert.equal(used.size, bombs.length, "two bombs share a tile");
    }
  }
});
