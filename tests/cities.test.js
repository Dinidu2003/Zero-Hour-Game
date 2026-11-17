/*
 * Tests for the city pool.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cities = require("../src/levels/cities");

test("every city has a name and valid coordinates", () => {
  assert.ok(cities.list().length >= 8);
  for (const city of cities.list()) {
    assert.ok(city.name);
    assert.ok(Math.abs(city.latitude) <= 90);
    assert.ok(Math.abs(city.longitude) <= 180);
  }
});

test("city names are unique (the weather cache uses the name as its key)", () => {
  const names = cities.list().map((city) => city.name);
  assert.equal(new Set(names).size, names.length);
});

test("pick returns a city from the pool, and can be controlled in tests", () => {
  assert.equal(cities.pick(() => 0).name, "London");
  assert.equal(cities.pick(() => 3).name, "Dubai");
  assert.ok(cities.list().includes(cities.pick()));
});