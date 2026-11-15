/*
 * Data access for users. Contains SQL only, no business rules.
 * Written with Claude assistance; reviewed by me.
 */

const db = require("../db/database");

const selectByUsername = db.prepare("SELECT * FROM users WHERE username = ?");
const insertUser = db.prepare(
  "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)"
);
const updateAttempts = db.prepare(
  "UPDATE users SET failed_attempts = ? WHERE id = ?"
);
const updateLock = db.prepare(
  "UPDATE users SET failed_attempts = 0, locked_until = ? WHERE id = ?"
);
const clearFailures = db.prepare(
  "UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?"
);

function findByUsername(username) {
  return selectByUsername.get(username) || null;
}

function create(username, passwordHash) {
  const info = insertUser.run(username, passwordHash, Date.now());
  return { id: Number(info.lastInsertRowid), username };
}

function setFailedAttempts(userId, count) {
  updateAttempts.run(count, userId);
}

function lock(userId, until) {
  updateLock.run(until, userId);
}

function resetFailures(userId) {
  clearFailures.run(userId);
}

module.exports = {
  findByUsername,
  create,
  setFailedAttempts,
  lock,
  resetFailures
};