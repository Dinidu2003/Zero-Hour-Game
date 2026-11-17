/*
 * Places a level's bombs at random, but repeatably: the same seed always
 * gives the same layout, so the layout can be saved as one number with the
 * mission and a page refresh can't re-roll it. Pure function: no database,
 * no clock. Bombs always sit on floor reachable from the start.
 * Written with Claude assistance; reviewed by me.
 */

const MIN_FROM_START = 6; // path steps from the start pad
const MIN_APART = 4;      // tiles between two bombs

// Small seeded random generator (mulberry32).
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every floor tile reachable from the start, with its path distance.
function reachable(level) {
  const seen = new Map([[`${level.start.x},${level.start.y}`, 0]]);
  const queue = [[level.start.x, level.start.y]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const d = seen.get(`${x},${y}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (level.map[ny]?.[nx] === "." && !seen.has(key)) {
        seen.set(key, d + 1);
        queue.push([nx, ny]);
      }
    }
  }
  return seen;
}

// Returns the level's bombs with random x and y. Ids and modules are kept.
function placeBombs(level, seed) {
  const random = rng(seed);
  const candidates = [...reachable(level)]
    .filter(([key, d]) => {
      const [x, y] = key.split(",").map(Number);
      return d >= MIN_FROM_START &&
        Math.hypot(x - level.start.x, y - level.start.y) >= 3;
    })
    .map(([key]) => key.split(",").map(Number));

  const placed = [];
  return level.bombs.map((bomb) => {
    let chosen = null;
    for (let attempt = 0; attempt < 300 && !chosen; attempt++) {
      const [x, y] = candidates[Math.floor(random() * candidates.length)];
      const farEnough = placed.every((p) => Math.hypot(p.x - x, p.y - y) >= MIN_APART);
      if (farEnough) chosen = { x, y };
    }
    if (!chosen) {
      // Very crowded map: take any tile that is not already used.
      const [x, y] = candidates.find(([cx, cy]) => !placed.some((p) => p.x === cx && p.y === cy));
      chosen = { x, y };
    }
    placed.push(chosen);
    return { ...bomb, x: chosen.x, y: chosen.y };
  });
}

module.exports = { placeBombs };
