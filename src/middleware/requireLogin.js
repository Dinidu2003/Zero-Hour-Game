/*
 * Middleware: blocks requests that don't have a logged-in session.
 * Written with Claude assistance; reviewed by me.
 */

module.exports = function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Please log in." });
  }
  next();
};