/*
 * Defuse module: COOLING. The player counts only the chests to set the
 * coolant level. The answer is computed on the server.
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");

module.exports = {
  id: "cooling",
  label: "COOLING",
  prompt: "COUNT THE CHESTS, ENTER THE COOLANT LEVEL",
  hint: "Level = number of chests only. Ignore the fish.",
  timeLimitSec: config.DEFUSE_TIME_SEC,
  input: { type: "number" },
  correctAnswer: ({ chest }) => chest
};
