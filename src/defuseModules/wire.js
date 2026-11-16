/*
 * Defuse module: WIRE CUT. The player counts the fish in the X-ray scan,
 * applies the manual's rule, and cuts a wire. The rule is applied on the
 * SERVER: the browser only submits a wire number, so it never learns which
 * wire is safe. Same shape as a puzzle type, so PuzzleService uses it
 * unchanged.
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");

const WIRES = [
  { index: 0, color: "red" },
  { index: 1, color: "blue" },
  { index: 2, color: "green" }
];

module.exports = {
  id: "wire",
  label: "WIRE CUT",
  prompt: "COUNT THE FISH, THEN CUT THE RIGHT WIRE",
  hint: "Divide the fish count by 3. Remainder 0 = RED, 1 = BLUE, 2 = GREEN.",
  timeLimitSec: config.DEFUSE_TIME_SEC,
  input: { type: "wires", options: WIRES },
  validAnswers: WIRES.map((wire) => wire.index),
  // The API value becomes a rule: the fish count picks the safe wire.
  correctAnswer: ({ fish }) => fish % 3
};