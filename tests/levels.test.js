/*
 * Tests for level data (catches typos in a hand-written map).
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const levels = require("../src/levels");
const defuseModules = require("../src/defuseModules");

test("every map is a rectangle of walls and floor", () => {
  for (const level of levels.list()) {
    const width = level.map[0].length;
    for (const row of level.map) {
      assert.equal(row.length, width, `level ${level.id}: uneven row`);
      assert.match(row, /^[#.]+$/);
    }
  }
});

test("start and bombs are on floor, ids are unique, modules exist", () => {
  for (const level of levels.list()) {
    assert.equal(level.map[level.start.y][level.start.x], ".");
    const ids = new Set();
    for (const bomb of level.bombs) {
      assert.equal(level.map[bomb.y][bomb.x], ".", `bomb ${bomb.id} is in a wall`);
      assert.ok(!ids.has(bomb.id), `duplicate bomb id ${bomb.id}`);
      ids.add(bomb.id);
      assert.ok(bomb.modules.length > 0);
      for (const moduleId of bomb.modules) {
        assert.ok(defuseModules.ids().includes(moduleId));
      }
    }
  }
});

test("every bomb can be reached from the start", () => {
  for (const level of levels.list()) {
    const seen = new Set([`${level.start.x},${level.start.y}`]);
    const queue = [[level.start.x, level.start.y]];
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const key = `${nx},${ny}`;
        if (level.map[ny]?.[nx] === "." && !seen.has(key)) {
          seen.add(key);
          queue.push([nx, ny]);
        }
      }
    }
    for (const bomb of level.bombs) {
      assert.ok(seen.has(`${bomb.x},${bomb.y}`), `bomb ${bomb.id} is unreachable`);
    }
  }
});

test("every level has a city with valid coordinates", () => {
  for (const level of levels.list()) {
    assert.ok(level.city.name);
    assert.ok(Math.abs(level.city.latitude) <= 90);
    assert.ok(Math.abs(level.city.longitude) <= 180);
  }
});