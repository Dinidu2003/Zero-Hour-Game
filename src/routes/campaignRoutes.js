/*
 * HTTP layer for campaigns. The user comes from the session, never from
 * the request. Cities and climates come from our own data.
 * Written with Claude assistance; reviewed by me.
 */

const express = require("express");
const campaignService = require("../services/CampaignService");

const router = express.Router();

// Start a new campaign (abandons any campaign in progress).
router.post("/campaign/start", async (req, res) => {
  const { mission } = await campaignService.startCampaign(req.session.userId);
  res.status(201).json(campaignService.toPublic(mission));
});

// Move to the next sector (only after the current one is cleared).
router.post("/campaign/next", async (req, res) => {
  const result = await campaignService.nextStage(req.session.userId);
  if (result.rejected) return res.status(409).json({ error: result.rejected });
  res.json(campaignService.toPublic(result.mission));
});

module.exports = router;