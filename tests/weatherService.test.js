/*
 * Tests for the weather cache and fallback. The weather client is
 * replaced with a fake, so no network is used.
 * Written with Claude assistance; reviewed by me.
 */

const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const config = require("../src/config");
const weatherClient = require("../src/services/WeatherClient");
const weatherService = require("../src/services/WeatherService");

let calls = 0;
let failing = false;
weatherClient.fetchCurrent = async () => {
  calls += 1;
  if (failing) throw new Error("service down");
  return { temperature: -3, wind: 10, precipitation: 0, isDay: true };
};

const city = (name) => ({ name, latitude: 1, longitude: 1 });

beforeEach(() => {
  weatherService.clearCache();
  calls = 0;
  failing = false;
});

test("two requests within the cache time make only one API call", async () => {
  const a = await weatherService.getConditions(city("Testville"));
  const b = await weatherService.getConditions(city("Testville"));
  assert.equal(calls, 1);
  assert.equal(a.source, "live");
  assert.equal(b.source, "cache");
  assert.equal(a.modifiers.batteryPenalty, 30); // -3 C is cold
});

test("when the API fails and nothing is cached, conditions are neutral", async () => {
  failing = true;
  const c = await weatherService.getConditions(city("Nowhere"));
  assert.equal(c.source, "fallback");
  assert.equal(c.weather, null);
  assert.equal(c.modifiers.batteryPenalty, config.BATTERY_PENALTY);
});

test("when the API fails, old cached weather is still used", async () => {
  await weatherService.getConditions(city("Oldtown")); // fills the cache
  const original = config.WEATHER_TTL_MS;
  config.WEATHER_TTL_MS = 0; // treat the cache as expired
  failing = true;
  try {
    const c = await weatherService.getConditions(city("Oldtown"));
    assert.equal(c.source, "cache");
    assert.equal(c.weather.temperature, -3);
  } finally {
    config.WEATHER_TTL_MS = original;
  }
});