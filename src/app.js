/*
 * Assembles the Express application. Contains no game logic.
 */

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const path = require("path");
const config = require("./config");
require("./db/database"); // opens the database and creates the tables
const authRoutes = require("./routes/authRoutes");
const puzzleRoutes = require("./routes/puzzleRoutes");
const netlogRoutes = require("./routes/netlogRoutes");
const missionRoutes = require("./routes/missionRoutes");
const requireLogin = require("./middleware/requireLogin");
const {
  loginLimiter,
  registerLimiter,
  apiLimiter
} = require("./middleware/rateLimiters");
const puzzleService = require("./services/PuzzleService");
const levels = require("./levels");
const weatherService = require("./services/WeatherService");
const eventLogger = require("./listeners/eventLogger");
const networkLog = require("./listeners/networkLog");

function createApp() {
  const app = express();

  // Wire up event listeners. This is the only place that knows who listens.
  eventLogger.register();
  networkLog.register();
  puzzleService.warmUp(); // start pre-fetching puzzles right away
  weatherService.warmUp(levels.list().map((level) => level.city));

  // Security headers. The default Content-Security-Policy only allows
  // scripts from our own server, so injected inline scripts cannot run.
  // upgrade-insecure-requests is off because we run on plain HTTP locally.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          "upgrade-insecure-requests": null
        }
      }
    })
  );

  app.use(express.json());

  // Session cookie. httpOnly: page JavaScript cannot read it.
  // sameSite: the browser won't send it on cross-site requests.
  // In production (HTTPS) we would also set secure: true.
  app.use(
    session({
      name: "zh.sid",
      secret: config.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        maxAge: config.SESSION_MAX_AGE_MS
      }
    })
  );

  app.use(express.static(path.join(__dirname, "..", "public")));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", application: "ZERO HOUR" });
  });

  app.use("/api", apiLimiter);

  // Public: register / login / logout / me (with stricter limits).
  app.use("/api/auth/login", loginLimiter);
  app.use("/api/auth/register", registerLimiter);
  app.use("/api/auth", authRoutes);

  // Everything below this line requires a logged-in session.
  app.use("/api", requireLogin);
  app.use("/api", puzzleRoutes);
  app.use("/api", netlogRoutes);
  app.use("/api", missionRoutes);

  return app;
}

module.exports = { createApp };