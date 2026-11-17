/*
 * HTTP layer for missions. The user comes from the server-side session,
 * never from the request, so players can only reach their own missions.
 * There is deliberately NO endpoint to "report a win": a mission can only
 * be completed by defusing every bomb through the defuse endpoint.
 */

const express = require("express");
const missionService = require("../services/MissionService");
const { FishApiError } = require("../services/FishApiClient");
const levels = require("../levels");
const cities = require("../levels/cities");
const weatherService = require("../services/WeatherService");

const router = express.Router();

// Start a mission (level 1 unless another level is given).
router.post("/missions", async (req, res) => {
  const requested = Number.parseInt((req.body || {}).level, 10);
  const levelId = Number.isInteger(requested) ? requested : 1;

  // Check the unlock first, so a locked level never triggers a weather call.
  if (!missionService.isUnlocked(req.session.userId, levelId)) {
    return res.status(403).json({ error: "That level is locked or does not exist." });
  }

  // A random city gives each mission fresh conditions. getConditions never
  // throws: if the weather service is down it returns neutral conditions.
  const conditions = await weatherService.getConditions(cities.pick());
  const mission = missionService.startMission(req.session.userId, levelId, conditions);
  res.status(201).json(missionService.toPublic(mission));
});

// The current mission (this is what makes a page refresh safe).
router.get("/missions/current", (req, res) => {
  const mission = missionService.getCurrent(req.session.userId);
  if (!mission) return res.status(404).json({ error: "No mission yet." });
  res.json(missionService.toPublic(mission));
});

// Open a bomb's defuse panel.
router.post("/missions/current/bombs/:bombId/open", async (req, res) => {
  const mission = missionService.getCurrent(req.session.userId);
  if (!mission) return res.status(404).json({ error: "No mission yet." });

  try {
    const result = await missionService.openBomb(mission, req.params.bombId);
    if (result.rejected) return res.status(409).json({ error: result.rejected });
    res.json({ panel: result.panel, ...missionService.toPublic(mission) });
  } catch (err) {
    if (err instanceof FishApiError) {
      console.error("Fish API problem:", err.message);
      return res.status(502).json({
        error: "The scanner is offline. Try again in a moment."
      });
    }
    throw err;
  }
});

// Submit an answer (a wire number) for a bomb.
router.post("/missions/current/bombs/:bombId/defuse", (req, res) => {
  const mission = missionService.getCurrent(req.session.userId);
  if (!mission) return res.status(404).json({ error: "No mission yet." });

  const { answer } = req.body || {};
  if (
    answer === undefined ||
    answer === null ||
    String(answer).trim() === "" ||
    !Number.isSafeInteger(Number(answer)) ||
    Number(answer) < 0
  ) {
    return res.status(400).json({
      error: "Please submit a valid non-negative whole number."
    });
  }

  const result = missionService.defuse(
    mission,
    req.params.bombId,
    Number(answer)
  );
  if (result.rejected) return res.status(409).json({ error: result.rejected });

  res.json({
    correct: result.correct,
    timedOut: Boolean(result.timedOut),
    stageCleared: Boolean(result.stageCleared),
    bombDefused: Boolean(result.bombDefused),
    ...missionService.toPublic(mission)
  });
});

module.exports = router;