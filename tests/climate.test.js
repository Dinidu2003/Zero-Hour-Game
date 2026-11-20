/*
 * Tests for sector climates (pure functions, no network).
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const config = require("../src/config");
const rules = require("../src/services/WeatherRules");

const mild = { temperature: 20, wind: 5, precipitation: 0, isDay: true };

test("a snowy sector is cold even when the live weather is warm", () => {
  const { modifiers, effects } = rules.fromWeather(mild, "snowy");
  assert.equal(modifiers.batteryPenalty, 30);
  assert.ok(effects.some((e) => e.id === "climate"));
  assert.ok(effects.some((e) => e.id === "cold"));
});

test("a rainy sector rains even when the live weather is dry", () => {
  const { modifiers, effects } = rules.fromWeather(mild, "rainy");
  assert.ok(modifiers.detectRange < config.DETECT_RANGE);
  assert.ok(effects.some((e) => e.id === "rain"));
});

test("a hot sector is hot even when the live weather is cool", () => {
  const { modifiers } = rules.fromWeather({ ...mild, temperature: 8 }, "hot");
  assert.equal(modifiers.timePenaltySec, 15);
});

test("with no live weather, the climate still applies", () => {
  const { modifiers } = rules.fromWeather(null, "snowy");
  assert.equal(modifiers.batteryPenalty, 30);
});

test("conditions keep the real live weather and record the climate", () => {
  const c = rules.buildConditions("Oslo", mild, "live", "snowy");
  assert.equal(c.climate, "snowy");
  assert.equal(c.weather.temperature, 20); // the real data is not rewritten
});