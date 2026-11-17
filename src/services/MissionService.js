/*
 * ZERO HOUR rules: missions, countdown, battery, defusing, win and lose.
 * Uses PuzzleService for puzzles and announces results through the event
 * bus. Knows nothing about HTTP. Never checks a module's NAME: it only
 * uses the module's shape, so adding modules needs no change here.
 * Written with Claude assistance; reviewed by me.
 */

const { randomInt } = require("crypto");
const puzzleService = require("./PuzzleService");
const missionScore = require("./MissionScore");
const missionRepo = require("../repositories/missionRepository");
const levels = require("../levels");
const layout = require("../levels/layout");
const defuseModules = require("../defuseModules");
const config = require("../config");
const weatherRules = require("./WeatherRules");
const { EVENTS, emit } = require("../events/eventBus");

// "missionId:bombId" -> { stage, puzzleId }. In memory on purpose: puzzles
// hold answers, which are never written to the database.
const bombState = new Map();

const keyOf = (mission, bombId) => `${mission.id}:${bombId}`;

// Milliseconds left on the countdown (can be negative).
function remainingMs(mission) {
  return mission.limitMs - mission.penaltyMs - (Date.now() - mission.startedAt);
}

function clearBombs(mission) {
  for (const key of [...bombState.keys()]) {
    if (key.startsWith(`${mission.id}:`)) bombState.delete(key);
  }
}

function fail(mission, reason) {
  mission.status = "failed";
  missionRepo.save(mission);
  clearBombs(mission);
  emit(EVENTS.MISSION_FAILED, { missionId: mission.id, reason });
}

function complete(mission) {
  const level = levels.get(mission.level);
  const result = missionScore.result({
    remainingMs: remainingMs(mission),
    limitMs: mission.limitMs,
    battery: mission.battery,
    bombs: level.bombs.length
  });
  mission.status = "completed";
  mission.score = result.points;
  mission.stars = result.stars;
  missionRepo.save(mission);
  clearBombs(mission);
  emit(EVENTS.MISSION_COMPLETED, {
    missionId: mission.id,
    score: result.points,
    stars: result.stars
  });
}

// The lazy check: called whenever something happens (no timer per player).
// Fails the mission if the countdown ran out or the battery is empty.
function refresh(mission) {
  if (mission.status !== "active") return mission;
  if (remainingMs(mission) <= 0) fail(mission, "time");
  else if (mission.battery <= 0) fail(mission, "battery");
  return mission;
}

// Level 1 is always open. Level N opens once level N-1 has been completed
// at least once. Checked on the server, so editing the page can't unlock
// a level. Uses best stars per level, so a failed replay can't re-lock it.
function isUnlocked(userId, levelId) {
  if (!levels.get(levelId)) return false;
  if (levelId === 1) return true;
  const best = missionRepo.bestStarsByLevel(userId);
  return (best[levelId - 1] || 0) > 0;
}

// Every level with the player's best stars and whether it is open.
function levelStatus(userId) {
  const best = missionRepo.bestStarsByLevel(userId);
  return levels.list().map((level) => ({
    id: level.id,
    name: level.name,
    bombs: level.bombs.length,
    timeLimitSec: level.timeLimitSec,
    stars: best[level.id] || 0,
    unlocked: isUnlocked(userId, level.id)
  }));
}

// Returns null for an unknown or locked level. "conditions" are the
// weather for the level's city (the route fetches them first); they are
// saved with the mission so a refresh can't re-roll the weather.
function startMission(
  userId,
  levelId,
  conditions = weatherRules.neutralConditions()
) {
  if (!isUnlocked(userId, levelId)) return null;
  const level = levels.get(levelId);

  missionRepo.abandonActiveForUser(userId); // one active mission at a time
  const mission = missionRepo.create(
    userId,
    level.id,
    level.timeLimitSec * 1000,
    config.BATTERY_START,
    conditions,
    randomInt(1, 2147483647)
  );

  emit(EVENTS.MISSION_STARTED, {
    missionId: mission.id,
    userId,
    level: level.id,
    city: conditions.city,
    weatherSource: conditions.source,
    effects: conditions.effects.map((effect) => effect.id)
  });

  return mission;
}

// The player's most recent mission (and apply a missed timeout).
function getCurrent(userId) {
  const mission = missionRepo.findLatestByUser(userId);
  return mission ? refresh(mission) : null;
}

// The bombs of THIS mission, with their random positions.
function bombsOf(mission) {
  const level = levels.get(mission.level);
  return mission.seed == null ? level.bombs : layout.placeBombs(level, mission.seed);
}

function findBomb(mission, bombId) {
  return bombsOf(mission).find((bomb) => bomb.id === bombId);
}

// Has this panel's own clock run out (plus the grace period)?
function panelExpired(puzzleId) {
  const timing = puzzleService.getTiming(puzzleId);
  if (!timing || timing.startedAt === null) return false;
  return (
    Date.now() > timing.startedAt + timing.limitMs + config.TIMEOUT_GRACE_MS
  );
}

// A failed cut (wrong answer, or the panel timed out). The weather decides
// how much it costs: cold drains more battery, heat costs more time.
function applyFailure(mission, bombId, reason) {
  const modifiers = (mission.conditions || weatherRules.neutralConditions())
    .modifiers;
  mission.penaltyMs += modifiers.timePenaltySec * 1000;
  mission.battery = Math.max(0, mission.battery - modifiers.batteryPenalty);

  emit(EVENTS.DEFUSE_FAILED, {
    missionId: mission.id,
    bomb: bombId,
    reason,
    battery: mission.battery
  });

  missionRepo.save(mission);
  refresh(mission); // may end the mission (battery 0 or time)
}

// What the browser may know about a defuse panel. Never the answer.
function panelFor(bomb, state, type) {
  const timing = puzzleService.getTiming(state.puzzleId);
  return {
    bombId: bomb.id,
    stage: state.stage + 1,
    totalStages: bomb.modules.length,
    module: {
      id: type.id,
      label: type.label,
      prompt: type.prompt,
      hint: type.hint,
      input: type.input
    },
    timeLimitSec: type.timeLimitSec,
    // null until the scan image has been served (clock not started yet)
    remainingMs:
      timing && timing.startedAt !== null
        ? Math.max(0, timing.startedAt + timing.limitMs - Date.now())
        : null,
    puzzle: {
      puzzleId: state.puzzleId,
      imageUrl: `/api/puzzle/${state.puzzleId}/image`
    }
  };
}

// The player presses E at a bomb: open (or re-open) its defuse panel.
// May throw FishApiError if the external service is down.
async function openBomb(mission, bombId) {
  refresh(mission);
  if (mission.status !== "active") {
    return { rejected: "This mission is over. Start a new one." };
  }

  const bomb = findBomb(mission, bombId);
  if (!bomb) return { rejected: "No such bomb." };
  if (mission.defused.includes(bomb.id)) {
    return { rejected: "That bomb is already defused." };
  }

  const key = keyOf(mission, bomb.id);
  let state = bombState.get(key);

  if (!state) {
    state = { stage: 0, puzzleId: null };
    bombState.set(key, state);
  }

  const type = defuseModules.get(bomb.modules[state.stage]);

  if (!state.puzzleId || !puzzleService.exists(state.puzzleId)) {
    const { puzzleId } = await puzzleService.createPuzzle(type);
    state.puzzleId = puzzleId;
  }

  return { panel: panelFor(bomb, state, type) };
}

// The player submits an answer (a wire or a number) on a bomb's panel.
function defuse(mission, bombId, answer) {
  refresh(mission);
  if (mission.status !== "active") {
    return { rejected: "This mission is over. Start a new one." };
  }

  const bomb = findBomb(mission, bombId);
  if (!bomb) return { rejected: "No such bomb." };
  if (mission.defused.includes(bomb.id)) {
    return { rejected: "That bomb is already defused." };
  }

  const key = keyOf(mission, bomb.id);
  const state = bombState.get(key);

  if (!state || !state.puzzleId) {
    return { rejected: "Open the bomb panel first." };
  }

  const type = defuseModules.get(bomb.modules[state.stage]);

  if (type.validAnswers && !type.validAnswers.includes(answer)) {
    return { rejected: "Pick one of the wires." }; // not a real cut: no penalty
  }

  // The panel's own clock ran out: even a correct answer counts as a failure.
  if (panelExpired(state.puzzleId)) {
    puzzleService.discard(state.puzzleId);
    state.puzzleId = null;
    applyFailure(mission, bomb.id, "timeout");
    return { correct: false, timedOut: true };
  }

  const result = puzzleService.checkAnswer(state.puzzleId, answer);
  state.puzzleId = null; // the scan is used up either way

  if (!result.found) {
    return { rejected: "That scan expired. Open the panel again." };
  }

  if (!result.correct) {
    applyFailure(mission, bomb.id, "wrong");
    return { correct: false };
  }

  // Correct. A bomb with several modules needs them all.
  state.stage += 1;

  if (state.stage < bomb.modules.length) {
    return { correct: true, stageCleared: true };
  }

  bombState.delete(key);
  mission.defused.push(bomb.id);

  const total = levels.get(mission.level).bombs.length;

  emit(EVENTS.BOMB_DEFUSED, {
    missionId: mission.id,
    bomb: bomb.id,
    defused: mission.defused.length,
    of: total
  });

  if (mission.defused.length >= total) complete(mission);
  else missionRepo.save(mission);

  return { correct: true, bombDefused: true };
}

// The safe view sent to the browser (never contains answers).
function toPublic(mission) {
  const level = levels.get(mission.level);
  const active = mission.status === "active";

  return {
    missionId: mission.id,
    status: mission.status,
    level: {
      id: level.id,
      name: level.name,
      city: level.city.name,
      map: level.map,
      start: level.start
    },
    bombs: bombsOf(mission).map((bomb) => ({
      id: bomb.id,
      x: bomb.x,
      y: bomb.y,
      defused: mission.defused.includes(bomb.id)
    })),
    totalBombs: level.bombs.length,
    defusedCount: mission.defused.length,
    battery: mission.battery,
    limitSec: mission.limitMs / 1000,
    remainingMs: active ? Math.max(0, remainingMs(mission)) : null,
    score: mission.score,
    stars: mission.stars,
    // Weather and its effects. Nothing secret: no answers in here.
    conditions: mission.conditions || weatherRules.neutralConditions()
  };
}

module.exports = {
  startMission,
  isUnlocked,
  levelStatus,
  getCurrent,
  refresh,
  openBomb,
  defuse,
  toPublic
};
