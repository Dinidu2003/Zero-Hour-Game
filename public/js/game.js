/*
 * The game canvas: map, robot, movement and the detector.
 * It never talks to the server. It reports what happens ("near a bomb",
 * "signal changed", "pressed E") through callbacks, and app.js decides
 * what those mean.
 */

const Game = (() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const TILE = 40;        // pixels per map tile
  const RADIUS = 0.28;    // robot half-size, in tiles
  const INTERACT = 1.0;   // you can press E this close (tiles)
  // These three are changed by the weather (see setConditions below).
  let SPEED = 4.2;        // tiles per second
  let REVEAL = 2.4;       // a bomb becomes visible this close (tiles)
  let DETECT = 9;         // detector range (tiles)

  const COLOR = {
    floor: "#15171b", grid: "#1d2025", wall: "#2d3238", wallEdge: "#454c55",
    amber: "#ffb000", red: "#ff2d2d", green: "#35ff7a", robot: "#35ff7a"
  };

  let map = [];
  let bombs = [];
  let start = { x: 1, y: 1 };
  let robot = { x: 1.5, y: 1.5 };
  let running = false;
  let frozen = false;
  let lastFrame = 0;
  let clock = 0;
  let nextBeep = 0;
  let nearBomb = null;
  let lastSignal = -1;
  const keys = new Set();
  const handlers = {};

  const on = (name, fn) => { handlers[name] = fn; };
  const emit = (name, ...args) => handlers[name] && handlers[name](...args);

  const isWall = (tx, ty) => map[ty]?.[tx] !== ".";

  // Is the robot's box free of walls when centred at (x, y)?
  function canStand(x, y) {
    for (const cx of [-RADIUS, RADIUS]) {
      for (const cy of [-RADIUS, RADIUS]) {
        if (isWall(Math.floor(x + cx), Math.floor(y + cy))) return false;
      }
    }
    return true;
  }

  function move(dt) {
    let dx = 0;
    let dy = 0;
    if (keys.has("w") || keys.has("arrowup")) dy -= 1;
    if (keys.has("s") || keys.has("arrowdown")) dy += 1;
    if (keys.has("a") || keys.has("arrowleft")) dx -= 1;
    if (keys.has("d") || keys.has("arrowright")) dx += 1;
    if (dx === 0 && dy === 0) return;

    const length = Math.hypot(dx, dy);
    dx = (dx / length) * SPEED * dt;
    dy = (dy / length) * SPEED * dt;
    // Each axis separately, so the robot slides along walls.
    if (canStand(robot.x + dx, robot.y)) robot.x += dx;
    if (canStand(robot.x, robot.y + dy)) robot.y += dy;
  }

  const distanceTo = (bomb) => Math.hypot(bomb.x + 0.5 - robot.x, bomb.y + 0.5 - robot.y);

  // The detector: nearest bomb that is not yet defused.
  function detect() {
    let nearest = null;
    let best = Infinity;
    for (const bomb of bombs) {
      if (bomb.defused) continue;
      const d = distanceTo(bomb);
      if (d < best) { best = d; nearest = bomb; }
    }

    const signal = nearest ? Math.max(0, 1 - best / DETECT) : 0;
    const close = nearest && best <= INTERACT ? nearest : null;

    if (close !== nearBomb) {
      nearBomb = close;
      emit("near", nearBomb);
    }
    if (Math.abs(signal - lastSignal) > 0.01) {
      lastSignal = signal;
      emit("signal", signal);
    }

    // Beeps get faster as the signal gets stronger.
    if (signal > 0 && clock >= nextBeep) {
      Sound.play("ping", signal);
      nextBeep = clock + (1.3 - 1.15 * signal);
    }
  }

  // ---------- drawing ----------
  function drawMap() {
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[y].length; x++) {
        const px = x * TILE;
        const py = y * TILE;
        if (map[y][x] === "#") {
          ctx.fillStyle = COLOR.wall;
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = COLOR.wallEdge;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        } else {
          ctx.fillStyle = COLOR.floor;
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = COLOR.grid;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        }
      }
    }
    // Start pad.
    ctx.strokeStyle = COLOR.green;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(start.x * TILE + 6, start.y * TILE + 6, TILE - 12, TILE - 12);
    ctx.setLineDash([]);
  }

  function drawBombs() {
    for (const bomb of bombs) {
      const cx = (bomb.x + 0.5) * TILE;
      const cy = (bomb.y + 0.5) * TILE;
      const d = distanceTo(bomb);

      if (bomb.defused) {
        ctx.fillStyle = COLOR.green;
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#06140b";
        ctx.font = "bold 16px monospace";
        ctx.textAlign = "center";
        ctx.fillText("✓", cx, cy + 5);
        continue;
      }
      if (d > REVEAL) continue; // hidden until you are close

      // Blinks faster the closer you are.
      const rate = 2 + (REVEAL - d) * 3;
      const on = Math.sin(clock * rate * Math.PI) > -0.2;
      ctx.fillStyle = on ? COLOR.amber : "#7a5400";
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a1200";
      ctx.font = "bold 16px monospace";
      ctx.textAlign = "center";
      ctx.fillText("!", cx, cy + 5);
      ctx.fillStyle = COLOR.amber;
      ctx.font = "bold 12px monospace";
      ctx.fillText(bomb.id, cx, cy - 18);
    }
  }

  function drawRobot() {
    const cx = robot.x * TILE;
    const cy = robot.y * TILE;

    // Radar ring that expands from the robot.
    const phase = (clock * 0.8) % 1;
    ctx.strokeStyle = `rgba(53, 255, 122, ${0.35 * (1 - phase)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + phase * REVEAL * TILE * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;

    ctx.shadowColor = COLOR.robot;
    ctx.shadowBlur = 12;
    ctx.fillStyle = COLOR.robot;
    ctx.fillRect(cx - 10, cy - 10, 20, 20);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#06140b";
    ctx.fillRect(cx - 5, cy - 5, 10, 10);
  }

  function drawPrompt() {
    if (!nearBomb || frozen) return;
    const text = `[E] DEFUSE BOMB ${nearBomb.id}`;
    const cx = robot.x * TILE;
    const cy = robot.y * TILE - 26;
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    const width = ctx.measureText(text).width + 14;
    ctx.fillStyle = "#ffb000";
    ctx.fillRect(cx - width / 2, cy - 12, width, 20);
    ctx.fillStyle = "#1a1200";
    ctx.fillText(text, cx, cy + 3);
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    clock += dt;

    if (!frozen) move(dt);
    detect();

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMap();
    drawBombs();
    drawRobot();
    drawPrompt();
    requestAnimationFrame(frame);
  }

  // ---------- keyboard ----------
  const GAME_KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "e"];

  document.addEventListener("keydown", (event) => {
    if (!running || event.target.tagName === "INPUT") return;
    const key = event.key.toLowerCase();
    if (!GAME_KEYS.includes(key)) return;
    event.preventDefault();
    if (frozen) return;
    if (key === "e") {
      if (nearBomb) emit("interact", nearBomb);
    } else {
      keys.add(key);
    }
  });
  document.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  // ---------- public interface ----------
  // Start (or restart) a level from the server's mission state.
  function setup(state) {
    map = state.level.map;
    start = state.level.start;
    bombs = state.bombs;
    robot = { x: start.x + 0.5, y: start.y + 0.5 };
    canvas.width = map[0].length * TILE;
    canvas.height = map.length * TILE;
    keys.clear();
    frozen = false;
    nearBomb = null;
    lastSignal = -1;
    nextBeep = 0;
    clock = 0;
    if (!running) {
      running = true;
      lastFrame = performance.now();
      requestAnimationFrame(frame);
    }
  }

  // The server sends weather modifiers with every mission state.
  function setConditions(modifiers) {
    SPEED = modifiers.speed;
    REVEAL = modifiers.revealRadius;
    DETECT = modifiers.detectRange;
  }

  function update(state) {
    bombs = state.bombs;
    if (state.conditions) setConditions(state.conditions.modifiers);
  }
  function setFrozen(value) { frozen = value; keys.clear(); }
  function stop() { running = false; keys.clear(); }

  return { setup, update, setFrozen, stop, on };
})();