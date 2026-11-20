/*
 * Animated login-screen background, drawn in code (no image or video
 * files): the game's own floor plan as a blueprint, a robot that patrols
 * it, hidden bombs that pulse and get defused, the four campaign climates
 * cycling (clear, rain, snow, heat), and a giant countdown. It only runs
 * while the login screen is showing. Display only: it never touches the
 * game or the server.
 * Written with Claude assistance; reviewed by me.
 */

(() => {
  const canvas = document.getElementById("bgCanvas");
  const ctx = canvas.getContext("2d");
  const authView = document.getElementById("authView");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The same building as the campaign sectors (not secret).
  const MAP = [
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
  const COLS = MAP[0].length;
  const ROWS = MAP.length;

  // The robot's patrol route, in tile coordinates (always through doorways).
  const PATH = [
    [1.5, 5.5], [3.5, 5.5], [3.5, 2.5], [3.5, 5.5], [5.5, 5.5], [5.5, 9.5],
    [3.5, 9.5], [5.5, 9.5], [5.5, 5.5], [11.5, 5.5], [11.5, 2.5], [13.5, 2.5],
    [11.5, 2.5], [11.5, 5.5], [12.5, 5.5], [12.5, 9.5], [10.5, 9.5],
    [12.5, 9.5], [12.5, 5.5], [18.5, 5.5], [18.5, 2.5], [19.5, 2.5],
    [18.5, 2.5], [18.5, 5.5], [19.5, 5.5], [19.5, 9.5], [17.5, 9.5],
    [19.5, 9.5], [19.5, 5.5], [1.5, 5.5]
  ];
  const BOMB_SPOTS = [[3.5, 2.5], [3.5, 9.5], [13.5, 2.5], [10.5, 9.5], [19.5, 2.5], [17.5, 9.5]];

  const CLIMATES = [
    { label: "CLEAR SKIES", tint: null },
    { label: "HEAVY RAIN", tint: "80,140,255" },
    { label: "SNOWSTORM", tint: "150,200,255" },
    { label: "HEAT WAVE", tint: "255,120,0" }
  ];
  const SECTOR_SECONDS = 7;
  const SPEED = 3.2;         // robot, tiles per second
  const REARM_SECONDS = 10;  // a defused bomb re-arms after this long

  let w = 0;
  let h = 0;
  let tile = 0;
  let ox = 0;
  let oy = 0;
  let plan = null;
  const rain = [];
  const snow = [];
  const sparks = [];
  const trail = [];
  const bombs = BOMB_SPOTS.map(([x, y]) => ({ x, y, defusedAt: -999 }));
  const robot = { seg: 0, x: PATH[0][0], y: PATH[0][1], heading: 0 };
  const t0 = performance.now();
  let lastNow = t0;
  let lastDraw = 0;

  // The floor plan is drawn once into its own canvas.
  function buildPlan() {
    plan = document.createElement("canvas");
    plan.width = w;
    plan.height = h;
    const g = plan.getContext("2d");
    g.translate(ox, oy);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (MAP[y][x] === "#") {
          g.fillStyle = "rgba(255,176,0,.09)";
          g.fillRect(x * tile, y * tile, tile, tile);
          g.strokeStyle = "rgba(255,176,0,.24)";
        } else {
          g.strokeStyle = "rgba(255,255,255,.035)";
        }
        g.strokeRect(x * tile + 0.5, y * tile + 0.5, tile - 1, tile - 1);
      }
    }
  }

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
    // Cover the whole window, centred, so nothing is ever cut off.
    tile = Math.max(w / COLS, h / ROWS);
    ox = (w - COLS * tile) / 2;
    oy = (h - ROWS * tile) / 2;
    buildPlan();

    rain.length = 0;
    snow.length = 0;
    for (let i = 0; i < 170; i++) {
      rain.push({ x: Math.random() * w, y: Math.random() * h, speed: 520 + Math.random() * 300 });
    }
    for (let i = 0; i < 130; i++) {
      snow.push({
        x: Math.random() * w, y: Math.random() * h,
        speed: 35 + Math.random() * 50, size: 1.2 + Math.random() * 2.2,
        phase: Math.random() * 6.28
      });
    }
  }
  window.addEventListener("resize", resize);
  resize();

  const px = (tx) => ox + tx * tile;
  const py = (ty) => oy + ty * tile;

  function burst(x, y) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 170;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.9 });
    }
  }

  function step(dt, t) {
    // Move along the patrol route.
    const target = PATH[(robot.seg + 1) % PATH.length];
    const dx = target[0] - robot.x;
    const dy = target[1] - robot.y;
    const dist = Math.hypot(dx, dy);
    const move = SPEED * dt;
    if (dist > 0.001) robot.heading = Math.atan2(dy, dx);
    if (move >= dist) {
      robot.x = target[0];
      robot.y = target[1];
      robot.seg = (robot.seg + 1) % PATH.length;
    } else {
      robot.x += (dx / dist) * move;
      robot.y += (dy / dist) * move;
    }
    trail.push({ x: robot.x, y: robot.y });
    if (trail.length > 22) trail.shift();

    // Reaching an armed bomb defuses it.
    for (const bomb of bombs) {
      const armed = t - bomb.defusedAt > REARM_SECONDS;
      if (armed && Math.hypot(bomb.x - robot.x, bomb.y - robot.y) < 0.35) {
        bomb.defusedAt = t;
        burst(px(bomb.x), py(bomb.y));
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.95;
      s.vy *= 0.95;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
  }

  function drawBombs(t) {
    for (const bomb of bombs) {
      const cx = px(bomb.x);
      const cy = py(bomb.y);
      const defused = t - bomb.defusedAt <= REARM_SECONDS;
      if (defused) {
        ctx.fillStyle = "rgba(53,255,122,.9)";
        ctx.beginPath();
        ctx.arc(cx, cy, tile * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#06140b";
        ctx.font = `bold ${tile * 0.2}px monospace`;
        ctx.textAlign = "center";
        ctx.fillText("✓", cx, cy + tile * 0.07);
        continue;
      }
      // Pulses faster as the robot gets close.
      const near = Math.max(0, 1 - Math.hypot(bomb.x - robot.x, bomb.y - robot.y) / 5);
      const pulse = (t * (0.7 + near * 2.2)) % 1;
      ctx.strokeStyle = `rgba(255,176,0,${0.55 * (1 - pulse)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, tile * 0.14 + pulse * tile * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = Math.sin(t * (3 + near * 8)) > -0.2 ? "#ff2d2d" : "#5a1010";
      ctx.shadowColor = "#ffb000";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, tile * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawRobot(t) {
    // Fading trail.
    for (let i = 0; i < trail.length; i++) {
      ctx.fillStyle = `rgba(53,255,122,${(i / trail.length) * 0.35})`;
      const s = tile * (0.08 + (i / trail.length) * 0.1);
      ctx.fillRect(px(trail[i].x) - s / 2, py(trail[i].y) - s / 2, s, s);
    }
    const cx = px(robot.x);
    const cy = py(robot.y);

    // Radar cone in the direction of travel.
    const radius = tile * 3.2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, "rgba(53,255,122,.30)");
    grad.addColorStop(1, "rgba(53,255,122,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, robot.heading - 0.5, robot.heading + 0.5);
    ctx.closePath();
    ctx.fill();

    // Expanding ring.
    const phase = (t * 0.8) % 1;
    ctx.strokeStyle = `rgba(53,255,122,${0.4 * (1 - phase)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.2 + phase * tile * 1.6, 0, Math.PI * 2);
    ctx.stroke();

    // The robot itself.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(robot.heading);
    const k = tile / 40;
    ctx.shadowColor = "#35ff7a";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#1f8f4c";
    ctx.fillRect(-12 * k, -12 * k, 24 * k, 6 * k);
    ctx.fillRect(-12 * k, 6 * k, 24 * k, 6 * k);
    ctx.fillStyle = "#35ff7a";
    ctx.fillRect(-10 * k, -8 * k, 20 * k, 16 * k);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#06140b";
    ctx.fillRect(-5 * k, -5 * k, 8 * k, 10 * k);
    ctx.fillStyle = "#ffb000";
    ctx.fillRect(8 * k, -3 * k, 5 * k, 6 * k);
    ctx.restore();
  }

  function drawWeather(t, dt) {
    const idx = Math.floor(t / SECTOR_SECONDS) % CLIMATES.length;
    const f = (t % SECTOR_SECONDS) / SECTOR_SECONDS;
    const a = f < 0.12 ? f / 0.12 : f > 0.88 ? (1 - f) / 0.12 : 1; // fade in/out
    const climate = CLIMATES[idx];

    if (climate.tint) {
      ctx.fillStyle = `rgba(${climate.tint},${0.09 * a})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (idx === 1) {
      ctx.strokeStyle = `rgba(170,205,255,${0.4 * a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const r of rain) {
        r.y += r.speed * dt;
        r.x -= 40 * dt;
        if (r.y > h) { r.y = -20; r.x = Math.random() * w; }
        if (r.x < 0) r.x = w;
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + 3, r.y - 16);
      }
      ctx.stroke();
    }
    if (idx === 2) {
      ctx.fillStyle = `rgba(255,255,255,${0.8 * a})`;
      for (const s of snow) {
        s.y += s.speed * dt;
        s.x += Math.sin(t * 1.3 + s.phase) * 16 * dt;
        if (s.y > h) { s.y = -6; s.x = Math.random() * w; }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (idx === 3) {
      ctx.strokeStyle = `rgba(255,140,0,${0.1 * a})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const y0 = h * (0.1 + i * 0.1);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y = y0 + Math.sin(x * 0.012 + t * 2 + i) * 7;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // Sector label.
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,176,0,.75)";
    ctx.fillText(`SECTOR ${idx + 1}/4  ·  ${climate.label}  ·  LIVE FEED`, 22, 92);
  }

  // The countdown (left) and a robot status readout (right) sit in the
  // free space beside the centred login card, so the card never covers them.
  // On windows too narrow to have free space, they are skipped.
  function drawCountdown(t) {
    const CARD_HALF = 262;                       // half the card width, plus margin
    const free = w / 2 - CARD_HALF - 40;         // free width on each side
    const size = Math.min(64, free / (8 * 0.6)); // 8 characters, ~0.6 em each
    if (size < 24) return;

    const total = 3599 - (Math.floor(t) % 3600);
    const cs = String(Math.floor((1 - (t % 1)) * 99)).padStart(2, "0");
    const text =
      `${String(Math.floor(total / 60)).padStart(2, "0")}:` +
      `${String(total % 60).padStart(2, "0")}.${cs}`;
    const y = h / 2 + size / 3;

    // Left: the countdown.
    ctx.textAlign = "left";
    ctx.font = "bold 12px monospace";
    ctx.fillStyle = "rgba(255,176,0,.75)";
    ctx.fillText("DETONATION IN", 28, y - size - 6);
    ctx.font = `bold ${size}px monospace`;
    ctx.fillStyle = "rgba(255,45,45,.55)";
    ctx.shadowColor = "#ff2d2d";
    ctx.shadowBlur = 24;
    ctx.fillText(text, 28, y);
    ctx.shadowBlur = 0;

    // Right: robot status.
    const armed = bombs.filter((b) => t - b.defusedAt > REARM_SECONDS).length;
    ctx.textAlign = "right";
    ctx.font = "bold 12px monospace";
    ctx.fillStyle = "rgba(255,176,0,.75)";
    ctx.fillText("ROBOT STATUS", w - 28, y - size - 6);
    ctx.font = `bold ${size * 0.5}px monospace`;
    ctx.fillStyle = "rgba(53,255,122,.6)";
    ctx.shadowColor = "#35ff7a";
    ctx.shadowBlur = 16;
    ctx.fillText("ON PATROL", w - 28, y - size * 0.3);
    ctx.fillStyle = armed > 0 ? "rgba(255,176,0,.7)" : "rgba(53,255,122,.6)";
    ctx.shadowColor = armed > 0 ? "#ffb000" : "#35ff7a";
    ctx.fillText(`${armed} BOMBS ARMED`, w - 28, y + size * 0.3);
    ctx.shadowBlur = 0;
  }

  function drawStripes(t) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    for (const y of [0, h - 10]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, w, 10);
      ctx.clip();
      ctx.fillStyle = "#111";
      ctx.fillRect(0, y, w, 10);
      ctx.fillStyle = "#ffb000";
      for (let x = -40 + ((t * 20) % 40); x < w; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, y + 10);
        ctx.lineTo(x + 10, y + 10);
        ctx.lineTo(x + 20, y);
        ctx.lineTo(x + 10, y);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(now) {
    const t = (now - t0) / 1000;
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;

    // Dark background with a warm glow in the middle.
    const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    bg.addColorStop(0, "#1b1710");
    bg.addColorStop(1, "#08090a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.drawImage(plan, 0, 0);
    step(dt, t);
    drawBombs(t);
    drawRobot(t);

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life / 0.9);
      ctx.fillStyle = "#35ff7a";
      ctx.fillRect(s.x, s.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    drawWeather(t, dt);
    drawCountdown(t);
    drawStripes(t);

    // Dark vignette, so the login card stays easy to read.
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, "rgba(0,0,0,.25)");
    vig.addColorStop(1, "rgba(0,0,0,.75)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const visible = !authView.hidden;
    canvas.style.display = visible ? "block" : "none";
    if (!visible) { lastNow = now; return; }
    // Reduced motion: redraw only once a second.
    if (reduced && now - lastDraw < 1000) return;
    lastDraw = now;
    draw(now);
  }
  requestAnimationFrame(loop);
})();