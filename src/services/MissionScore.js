/*
 * Mission scoring maths. Pure functions: numbers in, numbers out.
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");

// Points and stars for a completed mission.
//   3 stars: at least half the time left and battery >= 80
//   2 stars: at least a quarter of the time left and battery >= 40
//   1 star:  completed
function result({ remainingMs, limitMs, battery, bombs }) {
  const left = Math.max(0, remainingMs);
  const seconds = Math.floor(left / 1000);

  const points =
    bombs * config.POINTS_PER_BOMB +
    seconds * config.POINTS_PER_SECOND +
    battery * config.POINTS_PER_BATTERY;

  const timeFraction = limitMs > 0 ? left / limitMs : 0;
  let stars = 1;
  if (timeFraction >= 0.5 && battery >= 80) stars = 3;
  else if (timeFraction >= 0.25 && battery >= 40) stars = 2;

  return { points, stars };
}

module.exports = { result };