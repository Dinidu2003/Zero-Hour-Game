/*
 * HTTP layer for the player's profile. The user comes from the session,
 * never from the request, so players can only see their own record.
 * Written with Claude assistance; reviewed by me.
 */

const express = require("express");
const profileService = require("../services/ProfileService");

const router = express.Router();

router.get("/profile", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(profileService.getProfile(req.session.userId, req.session.username));
});

module.exports = router;