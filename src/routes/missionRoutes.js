/*
 * HTTP layer for the current mission (one sector). The user comes from the
 * server-side session, never from the request. There is deliberately NO
 * endpoint to "report a win": a sector is only cleared by defusing every
 * bomb through the defuse endpoint.
 * Written with Claude assistance; reviewed by me.
 */

const express = require("express");
const missionService = require("../services/MissionService");
const campaignService = require("../services/CampaignService");
const { FishApiError } = require("../services/FishApiClient");

const router = express.Router();

// The current mission (this is what makes a page refresh safe).
router.get("/missions/current", (req, res) => {
  const mission = missionService.getCurrent(req.session.userId);
  if (!mission) return res.status(404).json({ error: "No mission yet." });
  res.json(campaignService.toPublic(mission));
});

// Open a bomb's defuse panel.
router.post("/missions/current/bombs/:bombId/open", async (req, res) => {
  const mission = missionService.getCurrent(req.session.userId);
  if (!mission) return res.status(404).json({ error: "No mission yet." });

  try {
    const result = await missionService.openBomb(mission, req.params.bombId);
    if (result.rejected) return res.status(409).json({ error: result.rejected });
    res.json({ panel: result.panel, ...campaignService.toPublic(mission) });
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

// Submit an answer (a wire number or a code) for a bomb.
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
    ...campaignService.toPublic(mission)
  });
});

module.exports = router;