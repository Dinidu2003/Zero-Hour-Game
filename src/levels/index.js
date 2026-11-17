/*
 * Level data. A map is a grid of text: "#" is wall, "." is floor.
 * The map is NOT secret (the browser needs it to draw the building).
 * Which wire is safe, and every answer, IS secret and never appears here.
 * ("city" is only a fallback label: the real city is picked per mission.)
 * Written with Claude assistance; reviewed by me.
 */

const lobby = [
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
];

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

const levelList = [
  {
    id: 1, name: "AquaCore Lobby", city: { name: "London", latitude: 51.51, longitude: -0.13 },
    timeLimitSec: 120, map: lobby, start: { x: 1, y: 5 },
    bombs: [
      { id: "A", x: 16, y: 2, modules: ["wire"] },
      { id: "B", x: 3, y: 10, modules: ["wire"] }
    ]
  },
  {
    id: 2, name: "AquaCore Offices", city: { name: "Colombo", latitude: 6.93, longitude: 79.86 },
    timeLimitSec: 150, map: tower, start: { x: 1, y: 5 },
    bombs: [
      { id: "A", x: 19, y: 2, modules: ["wire"] },
      { id: "B", x: 3, y: 10, modules: ["wire", "keypad"] },
      { id: "C", x: 12, y: 9, modules: ["keypad"] }
    ]
  },
  {
    id: 3, name: "AquaCore Reactor", city: { name: "Reykjavik", latitude: 64.15, longitude: -21.94 },
    timeLimitSec: 190, map: tower, start: { x: 1, y: 5 },
    bombs: [
      { id: "A", x: 2, y: 2, modules: ["wire", "cooling"] },
      { id: "B", x: 13, y: 2, modules: ["keypad"] },
      { id: "C", x: 18, y: 10, modules: ["wire", "keypad", "cooling"] },
      { id: "D", x: 9, y: 10, modules: ["cooling"] }
    ]
  },
  {
    id: 4, name: "AquaCore Vault", city: { name: "Dubai", latitude: 25.2, longitude: 55.27 },
    timeLimitSec: 210, map: tower, start: { x: 1, y: 5 },
    bombs: [
      { id: "A", x: 1, y: 1, modules: ["wire", "keypad"] },
      { id: "B", x: 20, y: 3, modules: ["cooling", "wire"] },
      { id: "C", x: 6, y: 10, modules: ["keypad"] },
      { id: "D", x: 14, y: 9, modules: ["wire", "cooling", "keypad"] }
    ]
  },
  {
    id: 5, name: "AquaCore Data Centre", city: { name: "Oslo", latitude: 59.91, longitude: 10.75 },
    timeLimitSec: 250, map: tower, start: { x: 1, y: 5 },
    bombs: [
      { id: "A", x: 7, y: 1, modules: ["wire", "keypad"] },
      { id: "B", x: 14, y: 1, modules: ["cooling"] },
      { id: "C", x: 20, y: 2, modules: ["keypad", "cooling"] },
      { id: "D", x: 1, y: 11, modules: ["wire", "wire"] },
      { id: "E", x: 17, y: 11, modules: ["wire", "keypad", "cooling"] }
    ]
  },
  {
    id: 6, name: "AquaCore Core", city: { name: "Singapore", latitude: 1.35, longitude: 103.82 },
    timeLimitSec: 300, map: tower, start: { x: 1, y: 5 },
    bombs: [
      { id: "A", x: 2, y: 2, modules: ["wire", "keypad", "cooling"] },
      { id: "B", x: 10, y: 1, modules: ["keypad", "wire"] },
      { id: "C", x: 18, y: 1, modules: ["cooling", "keypad"] },
      { id: "D", x: 4, y: 9, modules: ["wire", "cooling"] },
      { id: "E", x: 12, y: 11, modules: ["keypad", "keypad"] },
      { id: "F", x: 20, y: 10, modules: ["wire", "keypad", "cooling"] }
    ]
  }
];

function get(id) {
  return levelList.find((level) => level.id === id) || null;
}

function list() {
  return levelList;
}

module.exports = { get, list };
