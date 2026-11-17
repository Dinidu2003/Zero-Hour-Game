/*
 * Pool of cities for the weather API. A random city is chosen every time
 * a mission starts, so the conditions change from one play to the next.
 * Coordinates live here (our own data), never in a request from a player.
 * Written with Claude assistance; reviewed by me.
 */

const { randomInt } = require("crypto");

const pool = [
  { name: "London", latitude: 51.51, longitude: -0.13 },
  { name: "Colombo", latitude: 6.93, longitude: 79.86 },
  { name: "Reykjavik", latitude: 64.15, longitude: -21.94 },
  { name: "Dubai", latitude: 25.2, longitude: 55.27 },
  { name: "Oslo", latitude: 59.91, longitude: 10.75 },
  { name: "Singapore", latitude: 1.35, longitude: 103.82 },
  { name: "Cairo", latitude: 30.04, longitude: 31.24 },
  { name: "Moscow", latitude: 55.76, longitude: 37.62 },
  { name: "Sydney", latitude: -33.87, longitude: 151.21 },
  { name: "Mumbai", latitude: 19.08, longitude: 72.88 }
];

function list() {
  return pool;
}

// "pick" is a parameter so tests can control the randomness.
function pick(choose = (n) => randomInt(n)) {
  return pool[choose(pool.length)];
}

module.exports = { list, pick };