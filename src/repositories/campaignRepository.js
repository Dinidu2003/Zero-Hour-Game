/*
 * Data access for campaigns. Contains SQL only, no business rules.
 * Written with Claude assistance; reviewed by me.
 */

const { randomUUID } = require("crypto");
const db = require("../db/database");

const insert = db.prepare(`
  INSERT INTO campaigns (id, user_id, status, stage, score, stars, started_at)
  VALUES (?, ?, 'active', 1, 0, 0, ?)
`);
const selectById = db.prepare("SELECT * FROM campaigns WHERE id = ?");
const selectLatest = db.prepare(`
  SELECT * FROM campaigns
  WHERE user_id = ? AND status != 'abandoned'
  ORDER BY started_at DESC, rowid DESC
  LIMIT 1
`);
const update = db.prepare(`
  UPDATE campaigns
  SET status = ?, stage = ?, score = ?, stars = ?, finished_at = ?
  WHERE id = ?
`);
const abandonActive = db.prepare(`
  UPDATE campaigns SET status = 'abandoned', finished_at = ?
  WHERE user_id = ? AND status = 'active'
`);
const selectSummary = db.prepare(`
  SELECT
    COUNT(*) AS played,
    COALESCE(SUM(status = 'completed'), 0) AS completed,
    COALESCE(SUM(status = 'failed'), 0) AS failed,
    COALESCE(MAX(CASE WHEN status = 'completed' THEN score END), 0) AS best_score,
    COALESCE(MAX(CASE WHEN status = 'completed' THEN stars END), 0) AS best_stars
  FROM campaigns
  WHERE user_id = ? AND status IN ('completed', 'failed')
`);

function toCampaign(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    status: row.status,
    stage: row.stage,
    score: row.score,
    stars: row.stars
  };
}

function create(userId) {
  const id = randomUUID();
  insert.run(id, userId, Date.now());
  return toCampaign(selectById.get(id));
}

function findById(id) {
  return toCampaign(selectById.get(id));
}

function findLatestByUser(userId) {
  return toCampaign(selectLatest.get(userId));
}

function save(campaign) {
  const finishedAt = campaign.status === "active" ? null : Date.now();
  update.run(
    campaign.status, campaign.stage, campaign.score, campaign.stars,
    finishedAt, campaign.id
  );
}

function abandonActiveForUser(userId) {
  abandonActive.run(Date.now(), userId);
}

function getSummary(userId) {
  const row = selectSummary.get(userId);
  return {
    played: row.played,
    completed: row.completed,
    failed: row.failed,
    bestScore: row.best_score,
    bestStars: row.best_stars
  };
}

module.exports = {
  create,
  findById,
  findLatestByUser,
  save,
  abandonActiveForUser,
  getSummary
};