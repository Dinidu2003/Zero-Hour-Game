/*
 * Defuse module: KEYPAD. The code is fish + chests, so the player must
 * count both things. The answer is computed on the server.
 */

const config = require("../config");

module.exports = {
  id: "keypad",
  label: "KEYPAD",
  prompt: "COUNT FISH AND CHESTS, ENTER THE TOTAL",
  hint: "Code = number of fish + number of chests.",
  timeLimitSec: config.DEFUSE_TIME_SEC,
  input: { type: "number" },
  correctAnswer: ({ fish, chest }) => fish + chest
};
