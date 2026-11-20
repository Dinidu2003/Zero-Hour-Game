/*
 * Turns weather into game modifiers. Pure functions: weather in,
 * modifiers out. No network, no database, so it is easy to test.
 * A sector's CLIMATE guarantees its base effect (snowy is always cold,
 * hot is always hot, rainy is always raining), and live weather adds on
 * top. If there is no live weather, the climate still applies.
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");

const round = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const CLIMATE_CHIPS = {
  rainy: "RAINY SECTOR: heavy rain over the site",
  snowy: "SNOWY SECTOR: freezing snowstorm",
  hot: "HOT SECTOR: extreme heat wave"
};

// Used as the starting point when there is no live weather.
const CALM = { temperature: 15, wind: 5, precipitation: 0, isDay: true };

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

// Live weather, pushed far enough to match the sector's climate.
function effectiveWeather(weather, climate) {
  const w = { ...(weather || CALM) };
  if (climate === "rainy") w.precipitation = Math.max(w.precipitation, 1.2);
  if (climate === "snowy") w.temperature = Math.min(w.temperature, -2);
  if (climate === "hot") w.temperature = Math.max(w.temperature, 32);
  return w;
}

// weather: { temperature, wind, precipitation, isDay } or null.
// Returns { modifiers, effects }; effects is a list of { id, text }.
function fromWeather(weather, climate = "normal") {
  const modifiers = neutralModifiers();
  const effects = [];
  const x = config.WEATHER_EFFECTS;
  if (!weather && climate === "normal") return { modifiers, effects };

  const w = effectiveWeather(weather, climate);
  if (CLIMATE_CHIPS[climate]) {
    effects.push({ id: "climate", text: CLIMATE_CHIPS[climate] });
  }

  if (w.temperature <= config.COLD_BELOW_C) {
    modifiers.batteryPenalty = Math.round(modifiers.batteryPenalty * x.coldBatteryX);
    effects.push({ id: "cold", text: `COLD: a failed cut costs ${modifiers.batteryPenalty}% battery` });
  }
  if (w.temperature >= config.HOT_ABOVE_C) {
    modifiers.timePenaltySec = Math.round(modifiers.timePenaltySec * x.hotTimeX);
    effects.push({ id: "hot", text: `HEAT: a failed cut costs ${modifiers.timePenaltySec} s` });
  }
  if (w.precipitation >= config.RAIN_ABOVE_MM) {
    modifiers.detectRange = round(modifiers.detectRange * x.rainDetectX, 1);
    effects.push({ id: "rain", text: `RAIN: detector range cut to ${modifiers.detectRange} tiles` });
  }
  if (!w.isDay) {
    modifiers.revealRadius = round(modifiers.revealRadius * x.nightRevealX, 1);
    effects.push({ id: "night", text: `NIGHT: bombs only visible within ${modifiers.revealRadius} tiles` });
  }
  if (w.wind >= config.WIND_ABOVE_KMH) {
    modifiers.speed = round(modifiers.speed * x.windSpeedX, 2);
    effects.push({ id: "wind", text: "WIND: the robot moves more slowly" });
  }
  return { modifiers, effects };
}

// Everything the mission stores and the browser may see.
// source: "live" | "cache" | "fallback". "weather" is the REAL live data.
function buildConditions(cityName, weather, source, climate = "normal") {
  const { modifiers, effects } = fromWeather(weather, climate);
  return { city: cityName, climate, source, weather, modifiers, effects };
}

// Used when there is no weather (service offline, or an old mission).
function neutralConditions() {
  return buildConditions("Unknown", null, "fallback");
}

module.exports = { neutralModifiers, fromWeather, buildConditions, neutralConditions };