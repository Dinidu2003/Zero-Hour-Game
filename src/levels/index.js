/*
 * Level data. A map is a grid of text: "#" is wall, "." is floor.
 * The map is NOT secret (the browser needs it to draw the building).
 * Which wire is safe, and every answer, IS secret and never appears here.
 * Written with Claude assistance; reviewed by me.
 */

const level1 = {
  id: 1,
  name: "AquaCore Lobby",
  city: { name: "London", latitude: 51.51, longitude: -0.13 },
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

// A bigger building with three rooms on each floor.
const tower = [
  "######################",
  "#.......#......#.....#",
  "#.......#......#.....#",
  "#.......#......#.....#",
  "###.#######.######.###",
  "#....................#",
  "#....................#",
  "#####.######.######.##",
  "#.......#......#.....#",
  "#.......#......#.....#",
  "#.......#......#.....#",
  "#.......#......#.....#",
  "######################"
];

const level2 = {
  id: 2,
  name: "AquaCore Offices",
  city: { name: "Colombo", latitude: 6.93, longitude: 79.86 },
  timeLimitSec: 150,
  map: tower,
  start: { x: 1, y: 5 },
  bombs: [
    { id: "A", x: 19, y: 2, modules: ["wire"] },
    { id: "B", x: 3, y: 10, modules: ["wire", "keypad"] },
    { id: "C", x: 12, y: 9, modules: ["keypad"] }
  ]
};

const level3 = {
  id: 3,
  name: "AquaCore Reactor",
  city: { name: "Reykjavik", latitude: 64.15, longitude: -21.94 },
  timeLimitSec: 190,
  map: tower,
  start: { x: 1, y: 5 },
  bombs: [
    { id: "A", x: 2, y: 2, modules: ["wire", "cooling"] },
    { id: "B", x: 13, y: 2, modules: ["keypad"] },
    { id: "C", x: 18, y: 10, modules: ["wire", "keypad", "cooling"] },
    { id: "D", x: 9, y: 10, modules: ["cooling"] }
  ]
};

const all = [level1, level2, level3];

function get(id) {
  return all.find((level) => level.id === id) || null;
}

function list() {
  return all;
}

module.exports = { get, list };
