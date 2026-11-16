/*
 * Tests for the Open-Meteo client. The global fetch is replaced with a
 * fake, so no network is used.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fetchCurrent, WeatherApiError } = require("../src/services/WeatherClient");

const realFetch = global.fetch;
function fakeFetch(handler) {
  global.fetch = handler;
}
test.afterEach(() => {
  global.fetch = realFetch;
});

const reply = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body
});

test("a valid response becomes a clean weather object", async () => {
  fakeFetch(async () =>
    reply({ current: { temperature_2m: 4.4, wind_speed_10m: 7.9, precipitation: 0, is_day: 1 } })
  );
  const w = await fetchCurrent(51.51, -0.13);
  assert.deepEqual(w, { temperature: 4.4, wind: 7.9, precipitation: 0, isDay: true });
});

test("an unexpected response shape is rejected", async () => {
  fakeFetch(async () => reply({ current: { temperature_2m: "warm" } }));
  await assert.rejects(() => fetchCurrent(1, 1), WeatherApiError);
});

test("a network failure becomes a WeatherApiError", async () => {
  fakeFetch(async () => {
    throw new Error("offline");
  });
  await assert.rejects(() => fetchCurrent(1, 1), WeatherApiError);
});