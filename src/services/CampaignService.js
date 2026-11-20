/*
 * Campaign rules: four sectors in a row, with a real ending. Sits above
 * MissionService (one mission = one sector). The campaign status is
 * updated lazily, whenever a state is read (no timers per player).
 * Knows nothing about HTTP.
 * Written with Claude assistance; reviewed by me.
 */

const missionService = require("./MissionService");
const weatherService = require("./WeatherService");
const campaignScore = require("./CampaignScore");
const campaignRepo = require("../repositories/campaignRepository");
const missionRepo = require("../repositories/missionRepository");
const stages = require("../levels/campaign");
const cities = require("../levels/cities");
const config = require("../config");
const { EVENTS, emit } = require("../events/eventBus");

// Start one sector: pick a city of its climate, fetch the weather
// (never throws), and start the mission with the carried battery.
async function beginStage(campaign, stageNumber, battery) {
  const def = stages.get(stageNumber);
  const city = cities.pick(def.climate);
  const conditions = await weatherService.getConditions(city, def.climate);

  const mission = missionService.startMission(campaign.userId, def.levelId, conditions, {
    campaignId: campaign.id,
    stage: stageNumber,
    battery
  });
  campaign.stage = stageNumber;
  campaignRepo.save(campaign);
  emit(EVENTS.CAMPAIGN_STAGE_STARTED, {
    campaignId: campaign.id,
    stage: stageNumber,
    climate: def.climate
  });
  return mission;
}

async function startCampaign(userId) {
  campaignRepo.abandonActiveForUser(userId); // one active campaign at a time
  const campaign = campaignRepo.create(userId);
  emit(EVENTS.CAMPAIGN_STARTED, { campaignId: campaign.id, userId });
  const mission = await beginStage(campaign, 1, config.BATTERY_START);
  return { campaign, mission };
}

function totalScore(campaignId) {
  return missionRepo.completedByCampaign(campaignId).reduce((sum, m) => sum + m.score, 0);
}

function finish(campaign, status) {
  const done = missionRepo.completedByCampaign(campaign.id);
  campaign.status = status;
  campaign.score = done.reduce((sum, m) => sum + m.score, 0);
  campaign.stars =
    status === "completed" ? campaignScore.rating(done.map((m) => m.stars)) : 0;
  campaignRepo.save(campaign);
  emit(status === "completed" ? EVENTS.CAMPAIGN_COMPLETED : EVENTS.CAMPAIGN_FAILED, {
    campaignId: campaign.id,
    score: campaign.score,
    stars: campaign.stars
  });
}

// The lazy check: a failed sector fails the campaign, and the last
// sector completed completes it.
function sync(campaign, mission) {
  if (campaign.status !== "active") return campaign;
  if (!mission || mission.campaignId !== campaign.id) return campaign;

  if (mission.status === "failed") {
    finish(campaign, "failed");
  } else if (mission.status === "completed" && mission.stage >= stages.count()) {
    finish(campaign, "completed");
  }
  return campaign;
}

// Move on to the next sector. Only possible when the current sector is
// cleared and the campaign is still running.
async function nextStage(userId) {
  const campaign = campaignRepo.findLatestByUser(userId);
  if (!campaign) return { rejected: "No campaign yet." };

  const mission = missionService.getCurrent(userId);
  sync(campaign, mission);
  if (campaign.status !== "active") return { rejected: "This campaign is over." };

  if (!mission || mission.status !== "completed" || mission.stage !== campaign.stage) {
    return { rejected: "Clear the current sector first." };
  }

  const battery = Math.min(100, mission.battery + config.CAMPAIGN_RECHARGE);
  const next = await beginStage(campaign, campaign.stage + 1, battery);
  return { campaign, mission: next };
}

// The safe view sent to the browser: the mission state plus the campaign.
function toPublic(mission) {
  const state = missionService.toPublic(mission);
  const campaign = mission.campaignId ? campaignRepo.findById(mission.campaignId) : null;
  if (!campaign) return { ...state, campaign: null };

  sync(campaign, mission);
  const done = missionRepo.completedByCampaign(campaign.id);
  const def = stages.get(mission.stage);
  const next = stages.get(mission.stage + 1);

  return {
    ...state,
    campaign: {
      status: campaign.status,
      stage: mission.stage,
      totalStages: stages.count(),
      climate: def.climate,
      climateLabel: def.label,
      nextClimate: next ? next.label : null,
      score: totalScore(campaign.id),
      stars: campaign.stars,
      pips: stages.list().map((s) => ({
        stage: s.stage,
        label: s.label,
        climate: s.climate,
        state: done.some((d) => d.stage === s.stage)
          ? "cleared"
          : s.stage === mission.stage
            ? mission.status === "failed" ? "failed" : "current"
            : "locked"
      }))
    }
  };
}

module.exports = { startCampaign, nextStage, toPublic };