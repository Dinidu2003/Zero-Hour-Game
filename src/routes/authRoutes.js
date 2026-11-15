/*
 * HTTP layer for accounts: register, login, logout, who-am-I.
 * Creates and destroys sessions; the rules live in AuthService.
 * Written with Claude assistance; reviewed by me.
 */

const express = require("express");
const authService = require("../services/AuthService");

const { AuthError } = authService;
const router = express.Router();

// Create a fresh session for a user. regenerate() gives a NEW session ID,
// which prevents session fixation.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.save((err2) => (err2 ? reject(err2) : resolve()));
    });
  });
}

function handleError(res, err) {
  if (err instanceof AuthError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error("Unexpected auth error:", err);
  res.status(500).json({ error: "Unexpected server error." });
}

router.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const user = await authService.register(username, password);
    await startSession(req, user);
    res.status(201).json({ username: user.username });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const user = await authService.login(username, password);
    await startSession(req, user);
    res.json({ username: user.username });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/logout", (req, res) => {
  const userId = req.session.userId;
  req.session.destroy(() => {
    if (userId) authService.recordLogout(userId);
    res.clearCookie("zh.sid");
    res.json({ ok: true });
  });
});

router.get("/me", (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Not logged in." });
  }
  res.json({ username: req.session.username });
});

module.exports = router;