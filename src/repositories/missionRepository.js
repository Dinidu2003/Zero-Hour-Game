/*
 * Data access for missions. Contains SQL only, no business rules.
 */

const { randomUUID } = require("crypto");
const db = require("../db/database");

const insert = db.prepare(`
  INSERT INTO missions
    (id, user_id, level, status, started_at, limit_ms, penalty_ms, battery, defused, score, stars, weather, seed)
  VALUES (?, ?, ?, 'active', ?, ?, 0, ?, '[]', 0, 0, ?, ?)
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
    stars: row.stars,
    conditions: row.weather ? JSON.parse(row.weather) : null,
    seed: row.seed
  };
}

function create(userId, level, limitMs, battery, conditions, seed) {
  const id = randomUUID();
  insert.run(id, userId, level, Date.now(), limitMs, battery, JSON.stringify(conditions), seed);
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

const selectBest = db.prepare(`
  SELECT level, MAX(stars) AS stars FROM missions
  WHERE user_id = ? AND status = 'completed'
  GROUP BY level
`);
const selectSummary = db.prepare(`
  SELECT
    COUNT(*) AS played,
    COALESCE(SUM(status = 'completed'), 0) AS completed,
    COALESCE(SUM(status = 'failed'), 0) AS failed,
    COALESCE(MAX(score), 0) AS best_score
  FROM missions
  WHERE user_id = ? AND status IN ('completed', 'failed')
`);

// { 1: 3, 2: 1 } = best stars per completed level.
function bestStarsByLevel(userId) {
  const best = {};
  for (const row of selectBest.all(userId)) best[row.level] = row.stars;
  return best;
}

function getSummary(userId) {
  const row = selectSummary.get(userId);
  return {
    played: row.played,
    completed: row.completed,
    failed: row.failed,
    bestScore: row.best_score
  };
}

module.exports = {
  create,
  findLatestByUser,
  save,
  abandonActiveForUser,
  bestStarsByLevel,
  getSummary
};