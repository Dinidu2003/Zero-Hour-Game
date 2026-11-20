/*
 * Tests for the city pool.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cities = require("../src/levels/cities");

const CLIMATES = ["normal", "rainy", "snowy", "hot"];

test("every city has valid coordinates, and each climate has at least three", () => {
  for (const city of cities.list()) {
    assert.ok(city.name);
    assert.ok(CLIMATES.includes(city.climate));
    assert.ok(Math.abs(city.latitude) <= 90);
    assert.ok(Math.abs(city.longitude) <= 180);
  }
  for (const climate of CLIMATES) {
    assert.ok(cities.list().filter((c) => c.climate === climate).length >= 3);
  }
});

test("city names are unique (the weather cache uses the name as its key)", () => {
  const names = cities.list().map((city) => city.name);
  assert.equal(new Set(names).size, names.length);
});

test("pick returns a city of the requested climate, and can be controlled", () => {
  for (const climate of CLIMATES) {
    assert.equal(cities.pick(climate).climate, climate);
  }
  assert.equal(cities.pick("snowy", () => 0).name, "Reykjavik");
  assert.equal(cities.pick("hot", () => 0).name, "Dubai");
});