/*
 * ZERO HOUR configuration: every tunable number lives here.
 */

module.exports = {
  PORT: 3000,

  // Fish Game API
  FISH_API_URL: "http://marcconrad.com/uob/fish/api.php?out=json",
  API_TIMEOUT_MS: 15000,
  PUZZLE_TTL_MS: 10 * 60 * 1000,   // unanswered puzzles are discarded after 10 min
  TIMEOUT_GRACE_MS: 1000,          // extra time to cover network delay

  // Puzzle prefetch buffer
  PREFETCH_SIZE: 3,
  PREFETCH_MAX_AGE_MS: 5 * 60 * 1000,

  // Accounts
  BCRYPT_ROUNDS: Number(process.env.BCRYPT_ROUNDS) || 12,
  MAX_FAILED_LOGINS: 5,
  ACCOUNT_LOCKOUT_MS: 15 * 60 * 1000,

  // Session
  SESSION_SECRET: process.env.SESSION_SECRET || "dev-only-change-me",
  SESSION_MAX_AGE_MS: 2 * 60 * 60 * 1000,

  // Rate limiting
  LOGIN_LIMIT: 20,
  REGISTER_LIMIT: 10,
  API_LIMIT_PER_MINUTE: 600,

  // ZERO HOUR rules
  DEFUSE_TIME_SEC: 30,      // time to finish one defuse panel
  BATTERY_START: 100,
  CAMPAIGN_RECHARGE: 30,    // battery restored between sectors (max 100)
  BATTERY_PENALTY: 20,      // a failed cut costs this much battery
  TIME_PENALTY_SEC: 10,     // ...and this many seconds off the countdown
  POINTS_PER_BOMB: 200,
  POINTS_PER_SECOND: 5,
  POINTS_PER_BATTERY: 2,

  // Base robot values (the weather modifies these)
  ROBOT_SPEED: 4.2,         // tiles per second
  REVEAL_RADIUS: 2.4,       // a bomb becomes visible this close (tiles)
  DETECT_RANGE: 9,          // detector range (tiles)

  // Weather API (Open-Meteo, free, no key)
  WEATHER_API_URL: "https://api.open-meteo.com/v1/forecast",
  WEATHER_TIMEOUT_MS: 8000,
  WEATHER_TTL_MS: 10 * 60 * 1000,          // reuse a city's weather for 10 min
  WEATHER_STALE_MAX_MS: 60 * 60 * 1000,    // if the API is down, reuse up to 1 hour
  COLD_BELOW_C: 5,
  HOT_ABOVE_C: 30,
  RAIN_ABOVE_MM: 0.2,
  WIND_ABOVE_KMH: 30,
  WEATHER_EFFECTS: {
    coldBatteryX: 1.5,      // failed cut battery cost, multiplied
    hotTimeX: 1.5,          // failed cut time cost, multiplied
    rainDetectX: 0.65,      // detector range, multiplied
    nightRevealX: 0.65,     // bomb reveal radius, multiplied
    windSpeedX: 0.85        // robot speed, multiplied
  },

  // Ranks, by number of completed missions (highest matching wins)
  RANKS: [
    { min: 0, title: "Rookie" },
    { min: 1, title: "Sapper" },
    { min: 3, title: "Defuser" },
    { min: 10, title: "Ace" }
  ]
};

if (!process.env.SESSION_SECRET) {
  console.warn(
    "WARNING: SESSION_SECRET is not set. Copy .env.example to .env and set a real secret."
  );
}