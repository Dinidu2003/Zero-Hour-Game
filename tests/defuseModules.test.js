/*
 * Tests for defuse modules.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const defuseModules = require("../src/defuseModules");

test("the wire module picks the safe wire from the fish count", () => {
  const wire = defuseModules.get("wire");
  assert.equal(wire.correctAnswer({ fish: 9, chest: 4 }), 0); // red
  assert.equal(wire.correctAnswer({ fish: 7, chest: 4 }), 1); // blue
  assert.equal(wire.correctAnswer({ fish: 8, chest: 4 }), 2); // green
});

test("every module has the shape PuzzleService needs", () => {
  for (const id of defuseModules.ids()) {
    const type = defuseModules.get(id);
    assert.equal(type.id, id);
    assert.ok(type.label && type.prompt && type.hint);
    assert.ok(type.timeLimitSec > 0);
    assert.equal(typeof type.correctAnswer, "function");
    if (type.input.type === "wires") {
      assert.ok(Array.isArray(type.input.options));
    } else {
      assert.equal(type.input.type, "number");
    }
  }
});

test("keypad is fish + chests and cooling is chests only", () => {
  const sample = { fish: 7, chest: 4 };
  assert.equal(defuseModules.get("keypad").correctAnswer(sample), 11);
  assert.equal(defuseModules.get("cooling").correctAnswer(sample), 4);
});