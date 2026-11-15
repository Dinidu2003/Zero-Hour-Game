/*
 * HTTP layer for puzzle images. Serves the image from OUR server so the
 * browser never sees the original URL (which leaks the answer).
 * Written with Claude assistance; reviewed by me.
 */

const express = require("express");
const puzzleService = require("../services/PuzzleService");

const router = express.Router();

router.get("/puzzle/:puzzleId/image", (req, res) => {
  const result = puzzleService.getImage(req.params.puzzleId);
  if (!result) {
    return res.status(404).json({ error: "Puzzle not found." });
  }
  res.set("Content-Type", result.contentType);
  res.set("Cache-Control", "no-store");
  res.send(result.image);
});

module.exports = router;