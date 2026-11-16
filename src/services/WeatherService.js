/*
 * Weather for a level's city: a cache in front of WeatherClient, with a
 * safe fallback. NEVER throws: if the weather service is down, the game
 * continues with the last known weather, or neutral conditions.
 * Written with Claude assistance; reviewed by me.
 */

const weatherClient = require("./WeatherClient");
const weatherRules = require("./WeatherRules");
const config = require("../config");
const { EVENTS, emit } = require("../events/eventBus");

// cityName -> { weather, fetchedAt }
const cache = new Map();

// city: { name, latitude, longitude }. Always returns conditions.
async function getConditions(city) {
  const now = Date.now();
  const hit = cache.get(city.name);

  // Fresh enough: no network call at all.
  if (hit && now - hit.fetchedAt < config.WEATHER_TTL_MS) {
    return weatherRules.buildConditions(city.name, hit.weather, "cache");
  }

  try {
    const weather = await weatherClient.fetchCurrent(city.latitude, city.longitude);
    cache.set(city.name, { weather, fetchedAt: now });
    emit(EVENTS.WEATHER_UPDATED, { city: city.name });
    return weatherRules.buildConditions(city.name, weather, "live");
  } catch (err) {
    emit(EVENTS.WEATHER_FAILED, { city: city.name, reason: err.message });
    // Old weather is better than none (up to an hour).
    if (hit && now - hit.fetchedAt < config.WEATHER_STALE_MAX_MS) {
      return weatherRules.buildConditions(city.name, hit.weather, "cache");
    }
    return weatherRules.buildConditions(city.name, null, "fallback");
  }
}

// Fill the cache for every level's city at start-up (not on import,
// so tests never touch the network by accident).
function warmUp(cities) {
  for (const city of cities) {
    getConditions(city).catch(() => {});
  }
}

function clearCache() {
  cache.clear();
}

module.exports = { getConditions, warmUp, clearCache };