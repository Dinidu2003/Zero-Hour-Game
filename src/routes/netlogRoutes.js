/*
 * HTTP layer for the network log panel (login required).
 */

const express = require("express");
const networkLog = require("../listeners/networkLog");

const router = express.Router();

router.get("/netlog", (req, res) => {
  const after = Number.parseInt(req.query.after, 10);
  res.json({ entries: networkLog.getSince(Number.isFinite(after) ? after : 0) });
});

module.exports = router;