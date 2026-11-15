/*
 * ZERO HOUR configuration: every tunable number lives here.
 * Written with Claude assistance; reviewed by me.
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
  BATTERY_PENALTY: 20,      // a failed cut costs this much battery
  TIME_PENALTY_SEC: 10,     // ...and this many seconds off the countdown
  POINTS_PER_BOMB: 200,
  POINTS_PER_SECOND: 5,
  POINTS_PER_BATTERY: 2,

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