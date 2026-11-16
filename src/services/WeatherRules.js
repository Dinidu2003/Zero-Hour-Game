/*
 * Turns weather into game modifiers. Pure functions: weather in,
 * modifiers out. No network, no database, so it is easy to test.
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");

const round = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

// The values with no weather effect at all.
function neutralModifiers() {
  return {
    batteryPenalty: config.BATTERY_PENALTY,
    timePenaltySec: config.TIME_PENALTY_SEC,
    detectRange: config.DETECT_RANGE,
    revealRadius: config.REVEAL_RADIUS,
    speed: config.ROBOT_SPEED
  };
}

// weather: { temperature, wind, precipitation, isDay } or null.
// Returns { modifiers, effects } where effects is a list of
// { id, text } for the player to read.
function fromWeather(weather) {
  const modifiers = neutralModifiers();
  const effects = [];
  const x = config.WEATHER_EFFECTS;
  if (!weather) return { modifiers, effects };

  if (weather.temperature <= config.COLD_BELOW_C) {
    modifiers.batteryPenalty = Math.round(modifiers.batteryPenalty * x.coldBatteryX);
    effects.push({ id: "cold", text: `COLD: a failed cut costs ${modifiers.batteryPenalty}% battery` });
  }
  if (weather.temperature >= config.HOT_ABOVE_C) {
    modifiers.timePenaltySec = Math.round(modifiers.timePenaltySec * x.hotTimeX);
    effects.push({ id: "hot", text: `HEAT: a failed cut costs ${modifiers.timePenaltySec} s` });
  }
  if (weather.precipitation >= config.RAIN_ABOVE_MM) {
    modifiers.detectRange = round(modifiers.detectRange * x.rainDetectX, 1);
    effects.push({ id: "rain", text: `RAIN: detector range cut to ${modifiers.detectRange} tiles` });
  }
  if (!weather.isDay) {
    modifiers.revealRadius = round(modifiers.revealRadius * x.nightRevealX, 1);
    effects.push({ id: "night", text: `NIGHT: bombs only visible within ${modifiers.revealRadius} tiles` });
  }
  if (weather.wind >= config.WIND_ABOVE_KMH) {
    modifiers.speed = round(modifiers.speed * x.windSpeedX, 2);
    effects.push({ id: "wind", text: "WIND: the robot moves more slowly" });
  }
  return { modifiers, effects };
}

// Everything the mission stores and the browser may see.
// source: "live" | "cache" | "fallback"
function buildConditions(cityName, weather, source) {
  const { modifiers, effects } = fromWeather(weather);
  return { city: cityName, source, weather, modifiers, effects };
}

// Used when there is no weather (service offline, or an old mission).
function neutralConditions() {
  return buildConditions("Unknown", null, "fallback");
}

module.exports = { neutralModifiers, fromWeather, buildConditions, neutralConditions };