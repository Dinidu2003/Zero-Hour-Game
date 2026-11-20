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
const campaignRoutes = require("./routes/campaignRoutes");
const profileRoutes = require("./routes/profileRoutes");
const requireLogin = require("./middleware/requireLogin");
const {
  loginLimiter,
  registerLimiter,
  apiLimiter
} = require("./middleware/rateLimiters");
const puzzleService = require("./services/PuzzleService");
const cities = require("./levels/cities");
const weatherService = require("./services/WeatherService");
const eventLogger = require("./listeners/eventLogger");
const networkLog = require("./listeners/networkLog");

function createApp() {
  const app = express();

  // Wire up event listeners. This is the only place that knows who listens.
  eventLogger.register();
  networkLog.register();
  puzzleService.warmUp();               // pre-fetch puzzles right away
  weatherService.warmUp(cities.list()); // pre-fetch weather for every city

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
  app.use("/api", campaignRoutes);
  app.use("/api", profileRoutes);

  return app;
}

module.exports = { createApp };