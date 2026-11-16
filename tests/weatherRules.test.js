/*
 * Tests for the weather rules (pure functions, no network).
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const config = require("../src/config");
const rules = require("../src/services/WeatherRules");

const mild = { temperature: 18, wind: 5, precipitation: 0, isDay: true };

test("mild daytime weather has no effects and equals the base values", () => {
  const { modifiers, effects } = rules.fromWeather(mild);
  assert.deepEqual(effects, []);
  assert.deepEqual(modifiers, rules.neutralModifiers());
  assert.equal(modifiers.batteryPenalty, config.BATTERY_PENALTY);
});

test("cold makes a failed cut cost more battery", () => {
  const { modifiers, effects } = rules.fromWeather({ ...mild, temperature: 0 });
  assert.equal(modifiers.batteryPenalty, 30);
  assert.equal(effects[0].id, "cold");
});

test("heat makes a failed cut cost more time", () => {
  const { modifiers } = rules.fromWeather({ ...mild, temperature: 33 });
  assert.equal(modifiers.timePenaltySec, 15);
});

test("rain shrinks the detector range", () => {
  const { modifiers } = rules.fromWeather({ ...mild, precipitation: 1.2 });
  assert.ok(modifiers.detectRange < config.DETECT_RANGE);
  assert.ok(modifiers.detectRange > 5);
});

test("night shrinks the bomb reveal radius", () => {
  const { modifiers } = rules.fromWeather({ ...mild, isDay: false });
  assert.ok(modifiers.revealRadius < config.REVEAL_RADIUS);
});

test("strong wind slows the robot", () => {
  const { modifiers } = rules.fromWeather({ ...mild, wind: 45 });
  assert.ok(modifiers.speed < config.ROBOT_SPEED);
});

test("no weather data gives neutral conditions marked as fallback", () => {
  const c = rules.buildConditions("Atlantis", null, "fallback");
  assert.equal(c.source, "fallback");
  assert.equal(c.weather, null);
  assert.deepEqual(c.modifiers, rules.neutralModifiers());
});