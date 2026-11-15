/*
 * Assembles the Express application. Contains no game logic.
 * Written with Claude assistance; reviewed by me.
 */

const express = require("express");
const path = require("path");

function createApp() {
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", application: "ZERO HOUR" });
  });

  return app;
}

module.exports = { createApp };
