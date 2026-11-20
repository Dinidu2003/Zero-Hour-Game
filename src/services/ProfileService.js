/*
 * Builds a player's profile from their finished campaigns: rank, rank
 * progress and statistics. Rank rules live here (and in config).
 * Written with Claude assistance; reviewed by me.
 */

const campaignRepo = require("../repositories/campaignRepository");
const config = require("../config");

function rankFor(completed) {
  let title = config.RANKS[0].title;
  for (const rank of config.RANKS) {
    if (completed >= rank.min) title = rank.title;
  }
  return title;
}

// How far the player is towards the next rank. Pure function.
// config.RANKS must be in ascending order of "min".
function rankProgress(completed) {
  const ranks = config.RANKS;
  let index = 0;
  ranks.forEach((rank, i) => {
    if (completed >= rank.min) index = i;
  });

  const current = ranks[index];
  const next = ranks[index + 1] || null;
  if (!next) {
    return { current: current.title, next: null, target: null, completed, percent: 100 };
  }

  const percent = Math.round(
    ((completed - current.min) / (next.min - current.min)) * 100
  );
  return { current: current.title, next: next.title, target: next.min, completed, percent };
}

function getProfile(userId, username) {
  const stats = campaignRepo.getSummary(userId);
  return {
    username,
    rank: rankFor(stats.completed),
    rankProgress: rankProgress(stats.completed),
    stats
  };
}

module.exports = { getProfile, rankFor, rankProgress };