/*
 * Rate limiters. Account lockout (AuthService) protects one account;
 * these protect the server from one client hammering many endpoints.
 * Written with Claude assistance; reviewed by me.
 */

const rateLimit = require("express-rate-limit");
const config = require("../config");

function make(windowMs, limit, message, extra = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7", // sends RateLimit-* headers
    legacyHeaders: false,
    message: { error: message },
    ...extra
  });
}

// Only failed logins count, so normal players are never affected.
const loginLimiter = make(
  15 * 60 * 1000,
  config.LOGIN_LIMIT,
  "Too many login attempts. Try again later.",
  { skipSuccessfulRequests: true }
);

const registerLimiter = make(
  60 * 60 * 1000,
  config.REGISTER_LIMIT,
  "Too many accounts created from this address. Try again later."
);

const apiLimiter = make(
  60 * 1000,
  config.API_LIMIT_PER_MINUTE,
  "Too many requests. Slow down."
);

module.exports = { loginLimiter, registerLimiter, apiLimiter };