/*
 * Data access for missions. Contains SQL only, no business rules.
 * Written with Claude assistance; reviewed by me.
 */

const { randomUUID } = require("crypto");
const db = require("../db/database");

const insert = db.prepare(`
  INSERT INTO missions
    (id, user_id, level, status, started_at, limit_ms, penalty_ms, battery, defused, score, stars)
  VALUES (?, ?, ?, 'active', ?, ?, 0, ?, '[]', 0, 0)
`);
const selectById = db.prepare("SELECT * FROM missions WHERE id = ?");
const selectLatest = db.prepare(`
  SELECT * FROM missions
  WHERE user_id = ? AND status != 'abandoned'
  ORDER BY started_at DESC, rowid DESC
  LIMIT 1
`);
const updateMission = db.prepare(`
  UPDATE missions
  SET status = ?, penalty_ms = ?, battery = ?, defused = ?,
      score = ?, stars = ?, finished_at = ?
  WHERE id = ?
`);
const abandonActive = db.prepare(`
  UPDATE missions SET status = 'abandoned', finished_at = ?
  WHERE user_id = ? AND status = 'active'
`);

// Convert a database row (snake_case) into a plain JS object.
function toMission(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    level: row.level,
    status: row.status,
    startedAt: row.started_at,
    limitMs: row.limit_ms,
    penaltyMs: row.penalty_ms,
    battery: row.battery,
    defused: JSON.parse(row.defused),
    score: row.score,
    stars: row.stars
  };
}

function create(userId, level, limitMs, battery) {
  const id = randomUUID();
  insert.run(id, userId, level, Date.now(), limitMs, battery);
  return toMission(selectById.get(id));
}

function findLatestByUser(userId) {
  return toMission(selectLatest.get(userId));
}

function save(mission) {
  const finishedAt = mission.status === "active" ? null : Date.now();
  updateMission.run(
    mission.status,
    mission.penaltyMs,
    mission.battery,
    JSON.stringify(mission.defused),
    mission.score,
    mission.stars,
    finishedAt,
    mission.id
  );
}

function abandonActiveForUser(userId) {
  abandonActive.run(Date.now(), userId);
}

module.exports = { create, findLatestByUser, save, abandonActiveForUser };