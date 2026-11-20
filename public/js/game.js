/*
 * The game canvas: map, robot, movement, detector and visual effects.
 * It never talks to the server. It reports what happens ("near a bomb",
 * "signal changed", "pressed E") through callbacks, and app.js decides
 * what those mean. Effects (shake, sparks, weather) only REACT to the
 * state the server sent; they decide nothing about the game.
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
    amber: "#ffb000", red: "#ff2d2d", green: "#35ff7a"
  };

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let map = [];
  let bombs = [];
  let start = { x: 1, y: 1 };
  let robot = { x: 1.5, y: 1.5 };
  let heading = 0;
  let running = false;
  let frozen = false;
  let lastFrame = 0;
  let clock = 0;
  let nextBeep = 0;
  let nearBomb = null;
  let lastSignal = -1;
  let mapLayer = null;           // the map, pre-drawn once
  let flags = new Set();         // weather effect ids: rain, night, cold, hot, wind
  let shakeT = 0;
  let flash = 0;
  let lastBattery = null;
  let prevDefused = null;
  const trail = [];
  const sparks = [];
  const dust = [];
  const rain = [];
  const snow = [];
  const keys = new Set();
  const handlers = {};

  const on = (name, fn) => { handlers[name] = fn; };
  const emit = (name, ...args) => handlers[name] && handlers[name](...args);

  const isWall = (tx, ty) => map[ty]?.[tx] !== ".";
  const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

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

    heading = Math.atan2(dy, dx);
    const length = Math.hypot(dx, dy);
    dx = (dx / length) * SPEED * dt;
    dy = (dy / length) * SPEED * dt;
    // Each axis separately, so the robot slides along walls.
    if (canStand(robot.x + dx, robot.y)) robot.x += dx;
    if (canStand(robot.x, robot.y + dy)) robot.y += dy;

    trail.push({ x: robot.x, y: robot.y });
    if (trail.length > 16) trail.shift();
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

  // ---------- the map, drawn once into its own canvas ----------
  function buildMapLayer() {
    mapLayer = document.createElement("canvas");
    mapLayer.width = canvas.width;
    mapLayer.height = canvas.height;
    const g = mapLayer.getContext("2d");

    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[y].length; x++) {
        const px = x * TILE;
        const py = y * TILE;

        if (map[y][x] === "#") {
          g.fillStyle = "#3c434e";
          g.fillRect(px, py, TILE, TILE);
          g.fillStyle = "#3b424b";            // light edges (top, left)
          g.fillRect(px, py, TILE, 3);
          g.fillRect(px, py, 3, TILE);
          g.fillStyle = "#1a1d22";            // dark edges (bottom, right)
          g.fillRect(px, py + TILE - 3, TILE, 3);
          g.fillRect(px + TILE - 3, py, 3, TILE);
          g.fillStyle = "#4a525c";            // rivets
          g.fillRect(px + 6, py + 6, 2, 2);
          g.fillRect(px + TILE - 8, py + TILE - 8, 2, 2);
        } else {
          g.fillStyle = (x + y) % 2 ? "#232830" : "#262b34";
          g.fillRect(px, py, TILE, TILE);
          // a few specks of wear, always in the same places
          const h = hash(x, y);
          g.fillStyle = "#ffffff0d";
          g.fillRect(px + (h % 30) + 3, py + ((h >> 5) % 30) + 3, 2, 2);
          g.fillRect(px + ((h >> 9) % 30) + 3, py + ((h >> 13) % 30) + 3, 1, 1);
          g.strokeStyle = "#2f353e";
          g.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

          // shadow under a wall above this tile
          if (map[y - 1]?.[x] === "#") {
            const grad = g.createLinearGradient(0, py, 0, py + 14);
            grad.addColorStop(0, "rgba(0,0,0,.55)");
            grad.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = grad;
            g.fillRect(px, py, TILE, 14);
          }
        }
      }
    }

    // Start pad.
    const sx = start.x * TILE;
    const sy = start.y * TILE;
    g.fillStyle = "rgba(53,255,122,.08)";
    g.fillRect(sx + 4, sy + 4, TILE - 8, TILE - 8);
    g.strokeStyle = COLOR.green;
    g.setLineDash([4, 4]);
    g.strokeRect(sx + 5, sy + 5, TILE - 10, TILE - 10);
    g.setLineDash([]);
    g.fillStyle = COLOR.green;
    g.font = "bold 8px monospace";
    g.textAlign = "center";
    g.fillText("START", sx + TILE / 2, sy + TILE - 9);
  }

  // ---------- effects ----------
  function resetEffects() {
    trail.length = 0;
    sparks.length = 0;
    shakeT = 0;
    flash = 0;
    dust.length = 0;
    for (let i = 0; i < 30; i++) {
      dust.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 6,
        vy: (Math.random() - 0.5) * 6,
        size: Math.random() * 1.6 + 0.6
      });
    }
    snow.length = 0;
    for (let i = 0; i < 90; i++) {
      snow.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        speed: 35 + Math.random() * 45,
        size: 1.2 + Math.random() * 2,
        phase: Math.random() * 6.28
      });
    }
    rain.length = 0;
    for (let i = 0; i < 110; i++) {
      rain.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        speed: 380 + Math.random() * 220
      });
    }
  }

  function burst(cx, cy, color, count) {
    if (reduced) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 160;
      sparks.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.7 + Math.random() * 0.5,
        max: 1.2,
        color
      });
    }
  }

  function stepEffects(dt) {
    shakeT = Math.max(0, shakeT - dt);
    flash = Math.max(0, flash - dt * 2.2);
    if (flags.has("snow")) {
      for (const f of snow) {
        f.y += f.speed * dt;
        f.x += Math.sin(clock * 1.5 + f.phase) * 18 * dt;
        if (f.y > canvas.height) { f.y = -6; f.x = Math.random() * canvas.width; }
      }
    }

    for (const d of dust) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 0) d.x = canvas.width;
      if (d.x > canvas.width) d.x = 0;
      if (d.y < 0) d.y = canvas.height;
      if (d.y > canvas.height) d.y = 0;
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy *= 0.96;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    if (flags.has("rain")) {
      const slant = flags.has("wind") ? 140 : 30;
      for (const r of rain) {
        r.y += r.speed * dt;
        r.x += slant * dt;
        if (r.y > canvas.height) { r.y = -10; r.x = Math.random() * canvas.width; }
        if (r.x > canvas.width) r.x = 0;
      }
    }
  }

  // ---------- drawing ----------
  function drawSweep() {
    const cx = robot.x * TILE;
    const cy = robot.y * TILE;
    const radius = Math.min(DETECT * TILE, 260);
    const angle = clock * 1.6;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, "rgba(53,255,122,.16)");
    grad.addColorStop(1, "rgba(53,255,122,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, angle - 0.55, angle);
    ctx.closePath();
    ctx.fill();
  }

  function drawTrail() {
    for (let i = 0; i < trail.length; i++) {
      const alpha = (i / trail.length) * 0.3;
      ctx.fillStyle = `rgba(53,255,122,${alpha})`;
      const size = 6 + (i / trail.length) * 8;
      ctx.fillRect(trail[i].x * TILE - size / 2, trail[i].y * TILE - size / 2, size, size);
    }
    // the trail fades even when the robot stands still
    if (trail.length > 0 && !keys.size) trail.shift();
  }

  function drawBombs() {
    for (const bomb of bombs) {
      const cx = (bomb.x + 0.5) * TILE;
      const cy = (bomb.y + 0.5) * TILE;
      const d = distanceTo(bomb);

      if (bomb.defused) {
        ctx.fillStyle = "#0f3a1f";
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLOR.green;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.fillStyle = COLOR.green;
        ctx.font = "bold 16px monospace";
        ctx.textAlign = "center";
        ctx.fillText("✓", cx, cy + 5);
        continue;
      }
      if (d > REVEAL) continue; // hidden until you are close

      // Blinks and pulses faster the closer you are.
      const rate = 2 + (REVEAL - d) * 3;
      const on = Math.sin(clock * rate * Math.PI) > -0.2;
      const pulse = (clock * (0.8 + rate * 0.1)) % 1;

      ctx.strokeStyle = `rgba(255,176,0,${0.5 * (1 - pulse)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 12 + pulse * 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;

      ctx.shadowColor = COLOR.amber;
      ctx.shadowBlur = on ? 18 : 4;
      ctx.fillStyle = "#26211a";
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = COLOR.amber;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.shadowBlur = 0;

      ctx.fillStyle = on ? COLOR.red : "#5a1010";   // blinking LED
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLOR.amber;
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";
      ctx.fillText(bomb.id, cx, cy - 21);
    }
  }

  function drawRobot() {
    const cx = robot.x * TILE;
    const cy = robot.y * TILE;

    // Radar ring that expands from the robot.
    const phase = (clock * 0.8) % 1;
    ctx.strokeStyle = `rgba(53,255,122,${0.35 * (1 - phase)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + phase * REVEAL * TILE * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(heading);
    ctx.shadowColor = COLOR.green;
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#1f8f4c";               // treads
    ctx.fillRect(-12, -12, 24, 6);
    ctx.fillRect(-12, 6, 24, 6);
    ctx.fillStyle = COLOR.green;             // body
    ctx.fillRect(-10, -8, 20, 16);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#06140b";               // core
    ctx.fillRect(-5, -5, 8, 10);
    ctx.fillStyle = COLOR.amber;             // front sensor
    ctx.fillRect(8, -3, 5, 6);
    ctx.restore();
  }

  function drawSparks() {
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x, s.y, 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,255,255,.18)";
    for (const d of dust) ctx.fillRect(d.x, d.y, d.size, d.size);
  }

  // Weather you can see. All of it only reacts to the server's conditions.
  function drawWeather() {
    if (flags.has("snow")) {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      for (const f of snow) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (flags.has("cold")) {
      ctx.fillStyle = "rgba(120,180,255,.07)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (flags.has("hot")) {
      ctx.fillStyle = "rgba(255,120,0,.07)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (flags.has("rain")) {
      const slant = flags.has("wind") ? 0.35 : 0.08;
      ctx.strokeStyle = "rgba(160,200,255,.4)";
      ctx.beginPath();
      for (const r of rain) {
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - 18 * slant * 3, r.y - 14);
      }
      ctx.stroke();
    }
  }

  // Light fades towards the edges: a darker, tighter circle at night.
  function drawLight() {
    const night = flags.has("night");
    const cx = robot.x * TILE;
    const cy = robot.y * TILE;
    // The whole map stays visible. Night is only a little darker far away.
    const inner = TILE * (night ? 7 : 14);
    const outer = TILE * (night ? 18 : 30);
    const grad = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, night ? "rgba(0,0,0,.4)" : "rgba(0,0,0,.1)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Low battery: the edges glow red.
    if (lastBattery !== null && lastBattery <= 40) {
      const pulse = 0.12 + 0.08 * Math.sin(clock * 5);
      const g2 = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, canvas.height * 0.3,
        canvas.width / 2, canvas.height / 2, canvas.height * 0.85
      );
      g2.addColorStop(0, "rgba(255,45,45,0)");
      g2.addColorStop(1, `rgba(255,45,45,${pulse})`);
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function drawFlash() {
    if (flash <= 0) return;
    ctx.fillStyle = `rgba(255,45,45,${flash * 0.35})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawPrompt() {
    if (!nearBomb || frozen) return;
    const text = `[E] DEFUSE BOMB ${nearBomb.id}`;
    const cx = robot.x * TILE;
    const cy = robot.y * TILE - 28;
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    const width = ctx.measureText(text).width + 14;
    ctx.fillStyle = COLOR.amber;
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
    stepEffects(dt);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    if (shakeT > 0 && !reduced) {
      const m = shakeT * 22;
      ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    }
    ctx.drawImage(mapLayer, 0, 0);
    drawSweep();
    drawTrail();
    drawBombs();
    drawRobot();
    drawSparks();
    drawWeather();
    drawLight();
    drawFlash();
    ctx.restore();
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
    heading = 0;
    canvas.width = map[0].length * TILE;
    canvas.height = map.length * TILE;
    buildMapLayer();
    resetEffects();
    keys.clear();
    frozen = false;
    nearBomb = null;
    lastSignal = -1;
    nextBeep = 0;
    clock = 0;
    lastBattery = null;   // the first update() only sets a baseline
    prevDefused = null;
    if (!running) {
      running = true;
      lastFrame = performance.now();
      requestAnimationFrame(frame);
    }
  }

  // The server sends weather modifiers with every mission state.
  function setConditions(conditions) {
    SPEED = conditions.modifiers.speed;
    REVEAL = conditions.modifiers.revealRadius;
    DETECT = conditions.modifiers.detectRange;
    flags = new Set(conditions.effects.map((effect) => effect.id));
    if (conditions.climate === "snowy") flags.add("snow");
  }

  function update(state) {
    bombs = state.bombs;
    if (state.conditions) setConditions(state.conditions);

    // React to what the server decided: a battery loss shakes the screen,
    // a newly defused bomb throws green sparks.
    if (lastBattery !== null && state.battery < lastBattery) {
      shakeT = 0.45;
      flash = 1;
    }
    lastBattery = state.battery;

    const defusedIds = new Set(state.bombs.filter((b) => b.defused).map((b) => b.id));
    if (prevDefused !== null) {
      for (const bomb of state.bombs) {
        if (bomb.defused && !prevDefused.has(bomb.id)) {
          burst((bomb.x + 0.5) * TILE, (bomb.y + 0.5) * TILE, COLOR.green, 40);
        }
      }
    }
    prevDefused = defusedIds;
  }

  function setFrozen(value) { frozen = value; keys.clear(); }
  function stop() { running = false; keys.clear(); }

  return { setup, update, setFrozen, stop, on };
})();