/*
 * Level data. A map is a grid of text: "#" is wall, "." is floor.
 * The map is NOT secret (the browser needs it to draw the building).
 * Which wire is safe IS secret and never appears here.
 * Written with Claude assistance; reviewed by me.
 */

const level1 = {
  id: 1,
  name: "AquaCore Lobby",
  timeLimitSec: 120,
  map: [
    "####################",
    "#........#.........#",
    "#........#.........#",
    "#........#.........#",
    "####.#####.....#####",
    "#..................#",
    "#..................#",
    "####.#####.....#####",
    "#........#.........#",
    "#........#.........#",
    "#........#.........#",
    "#........#.........#",
    "####################"
  ],
  start: { x: 1, y: 5 },
  bombs: [
    { id: "A", x: 16, y: 2, modules: ["wire"] },
    { id: "B", x: 3, y: 10, modules: ["wire"] }
  ]
};

const all = [level1];

function get(id) {
  return all.find((level) => level.id === id) || null;
}

function list() {
  return all;
}

module.exports = { get, list };