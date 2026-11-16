/*
 * Interoperability layer for the SECOND external API: Open-Meteo.
 * The ONLY module that knows Open-Meteo exists. Like FishApiClient it
 * validates the response, uses a timeout, turns every failure into one
 * error type, and announces each call as an "api.call" event so the
 * Network Log shows both services.
 * Coordinates always come from our own level data, never from a player.
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");
const { EVENTS, emit } = require("../events/eventBus");

class WeatherApiError extends Error {}

// Returns { temperature, wind, precipitation, isDay }.
async function fetchCurrent(latitude, longitude) {
  const url =
    `${config.WEATHER_API_URL}?latitude=${latitude}&longitude=${longitude}` +
    "&current=temperature_2m,wind_speed_10m,precipitation,is_day";
  const label = "GET api.open-meteo.com/v1/forecast?current=weather";

  const started = Date.now();
  let response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(config.WEATHER_TIMEOUT_MS)
    });
  } catch (err) {
    emit(EVENTS.API_CALL, { label, status: "ERR", ok: false, ms: Date.now() - started });
    throw new WeatherApiError(`Network error: ${err.message}`);
  }

  emit(EVENTS.API_CALL, {
    label,
    status: response.status,
    ok: response.ok,
    ms: Date.now() - started
  });
  if (!response.ok) {
    throw new WeatherApiError(`HTTP ${response.status} from weather service`);
  }

  let data;
  try {
    data = await response.json();
  } catch (err) {
    throw new WeatherApiError("Weather service did not return valid JSON");
  }

  // Validate the shape before trusting it.
  const c = data && data.current;
  if (
    !c ||
    !Number.isFinite(c.temperature_2m) ||
    !Number.isFinite(c.wind_speed_10m) ||
    !Number.isFinite(c.precipitation) ||
    (c.is_day !== 0 && c.is_day !== 1)
  ) {
    throw new WeatherApiError("Weather service returned unexpected data");
  }

  return {
    temperature: c.temperature_2m,
    wind: c.wind_speed_10m,
    precipitation: c.precipitation,
    isDay: c.is_day === 1
  };
}

module.exports = { fetchCurrent, WeatherApiError };