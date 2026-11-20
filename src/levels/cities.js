/*
 * Pool of cities for the weather API, grouped by climate. Each campaign
 * sector picks a random city of its climate. Coordinates live here (our
 * own data), never in a request from a player.
 * Written with Claude assistance; reviewed by me.
 */

const { randomInt } = require("crypto");

const pool = [
  { name: "London", climate: "normal", latitude: 51.51, longitude: -0.13 },
  { name: "Paris", climate: "normal", latitude: 48.86, longitude: 2.35 },
  { name: "Sydney", climate: "normal", latitude: -33.87, longitude: 151.21 },
  { name: "Tokyo", climate: "normal", latitude: 35.68, longitude: 139.69 },

  { name: "Singapore", climate: "rainy", latitude: 1.35, longitude: 103.82 },
  { name: "Colombo", climate: "rainy", latitude: 6.93, longitude: 79.86 },
  { name: "Mumbai", climate: "rainy", latitude: 19.08, longitude: 72.88 },
  { name: "Kuala Lumpur", climate: "rainy", latitude: 3.14, longitude: 101.69 },

  { name: "Reykjavik", climate: "snowy", latitude: 64.15, longitude: -21.94 },
  { name: "Oslo", climate: "snowy", latitude: 59.91, longitude: 10.75 },
  { name: "Moscow", climate: "snowy", latitude: 55.76, longitude: 37.62 },
  { name: "Helsinki", climate: "snowy", latitude: 60.17, longitude: 24.94 },

  { name: "Dubai", climate: "hot", latitude: 25.2, longitude: 55.27 },
  { name: "Cairo", climate: "hot", latitude: 30.04, longitude: 31.24 },
  { name: "Riyadh", climate: "hot", latitude: 24.71, longitude: 46.68 },
  { name: "Phoenix", climate: "hot", latitude: 33.45, longitude: -112.07 }
];

function list() {
  return pool;
}

// "choose" is a parameter so tests can control the randomness.
function pick(climate = "normal", choose = (n) => randomInt(n)) {
  const options = pool.filter((city) => city.climate === climate);
  const from = options.length > 0 ? options : pool;
  return from[choose(from.length)];
}

module.exports = { list, pick };