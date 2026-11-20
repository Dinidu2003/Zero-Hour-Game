/*
 * The campaign: four sectors in a fixed order. Each sector uses one of
 * the existing levels and has a fixed climate. Nothing here is secret.
 * Written with Claude assistance; reviewed by me.
 */

const stageList = [
  { stage: 1, levelId: 1, climate: "normal", label: "CLEAR SKIES" },
  { stage: 2, levelId: 2, climate: "rainy", label: "HEAVY RAIN" },
  { stage: 3, levelId: 3, climate: "snowy", label: "SNOWSTORM" },
  { stage: 4, levelId: 5, climate: "hot", label: "HEAT WAVE" }
];

function get(stage) {
  return stageList.find((s) => s.stage === stage) || null;
}

function list() {
  return stageList;
}

function count() {
  return stageList.length;
}

module.exports = { get, list, count };