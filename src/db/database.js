/*
 * Opens the SQLite database and creates the tables if needed.
 * Written with Claude assistance; reviewed by me.
 */

const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dataDir = path.join(__dirname, "..", "..", "data");
fs.mkdirSync(dataDir, { recursive: true });

// Tests set DB_PATH=":memory:" so they never touch the real database.
const dbFile = process.env.DB_PATH || path.join(dataDir, "zero-hour.sqlite");
const db = new Database(dbFile);
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS missions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    level INTEGER NOT NULL,
    status TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    limit_ms INTEGER NOT NULL,
    penalty_ms INTEGER NOT NULL DEFAULT 0,
    battery INTEGER NOT NULL,
    defused TEXT NOT NULL DEFAULT '[]',
    score INTEGER NOT NULL DEFAULT 0,
    stars INTEGER NOT NULL DEFAULT 0,
    finished_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS campaigns (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL,
    stage INTEGER NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    stars INTEGER NOT NULL DEFAULT 0,
    started_at INTEGER NOT NULL,
    finished_at INTEGER
  );
`);

// Add columns introduced after the first version. Safe to run on every
// start, and no existing data is lost.
const missionColumns = db
  .prepare("PRAGMA table_info(missions)")
  .all()
  .map((column) => column.name);
for (const [name, type] of [
  ["weather", "TEXT"],
  ["seed", "INTEGER"],
  ["campaign_id", "TEXT"],
  ["stage", "INTEGER"]
]) {
  if (!missionColumns.includes(name)) {
    db.exec(`ALTER TABLE missions ADD COLUMN ${name} ${type}`);
  }
}

module.exports = db;