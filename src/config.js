/*
 * ZERO HOUR configuration: every tunable number lives here.
 * Written with Claude assistance; reviewed by me.
 */

module.exports = {
  PORT: 3000,

  SESSION_SECRET: process.env.SESSION_SECRET || "dev-only-change-me",
  SESSION_MAX_AGE_MS: 2 * 60 * 60 * 1000
};

if (!process.env.SESSION_SECRET) {
  console.warn(
    "WARNING: SESSION_SECRET is not set. Copy .env.example to .env and set a real secret."
  );
}
