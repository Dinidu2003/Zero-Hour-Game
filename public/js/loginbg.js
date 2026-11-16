/*
 * Animated login-screen background, drawn in code (no image or video
 * files): blueprint grid, radar sweep with blips, a big ticking countdown,
 * rising embers and hazard stripes. It only runs while the login screen
 * is showing. Display only: it never touches the game or the server.
 * Written with Claude assistance; reviewed by me.
 */

(() => {
  const canvas = document.getElementById("bgCanvas");
  const ctx = canvas.getContext("2d");
  const authView = document.getElementById("authView");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let w = 0;
  let h = 0;
  const t0 = performance.now();
  const blips = [];
  const embers = [];
  let lastDraw = 0;

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resize);
  resize();

  for (let i = 0; i < 45; i++) {
    embers.push({
      x: Math.random() * 2000,
      y: Math.random() * 1200,
      speed: 12 + Math.random() * 30,
      size: Math.random() * 2 + 0.7,
      drift: Math.random() * Math.PI * 2
    });
  }

  function draw(now) {
    const t = (now - t0) / 1000;

    // dark background with a warm glow in the middle
    const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    bg.addColorStop(0, "#1b1710");
    bg.addColorStop(1, "#08090a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // blueprint grid, slowly drifting
    ctx.strokeStyle = "rgba(255,176,0,.06)";
    ctx.lineWidth = 1;
    const step = 48;
    const off = (t * 8) % step;
    ctx.beginPath();
    for (let x = -step + off; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = -step + off; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();

    // radar in the middle
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.46;
    ctx.strokeStyle = "rgba(53,255,122,.14)";
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (R / 4) * i, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();

    const angle = t * 1.1;
    const sweep = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    sweep.addColorStop(0, "rgba(53,255,122,.28)");
    sweep.addColorStop(1, "rgba(53,255,122,0)");
    ctx.fillStyle = sweep;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, angle - 0.7, angle);
    ctx.closePath();
    ctx.fill();

    // a new blip now and then, near the sweep line
    if (Math.random() < 0.03 && blips.length < 9) {
      const r = R * (0.2 + Math.random() * 0.75);
      blips.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r, born: t });
    }
    for (let i = blips.length - 1; i >= 0; i--) {
      const age = t - blips[i].born;
      if (age > 4) { blips.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(255,176,0,${1 - age / 4})`;
      ctx.beginPath();
      ctx.arc(blips[i].x, blips[i].y, 4 + age * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // giant countdown along the bottom
    const total = 3599 - Math.floor(t) % 3600;
    const cs = String(Math.floor((1 - (t % 1)) * 99)).padStart(2, "0");
    const text =
      `${String(Math.floor(total / 60)).padStart(2, "0")}:` +
      `${String(total % 60).padStart(2, "0")}.${cs}`;
    ctx.font = `bold ${Math.min(120, w * 0.12)}px monospace`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,45,45,.2)";
    ctx.shadowColor = "#ff2d2d";
    ctx.shadowBlur = 30;
    ctx.fillText(text, w / 2, h - 26);
    ctx.shadowBlur = 0;

    // embers rising
    for (const e of embers) {
      e.y -= e.speed * 0.016;
      e.x += Math.sin(t + e.drift) * 0.25;
      if (e.y < -10) { e.y = h + 10; e.x = Math.random() * w; }
      ctx.fillStyle = "rgba(255,176,0,.5)";
      ctx.fillRect(e.x % w, e.y, e.size, e.size);
    }

    // hazard stripes along the top and bottom edges
    ctx.save();
    ctx.globalAlpha = 0.35;
    for (const y of [0, h - 10]) {
      ctx.beginPath();
      ctx.rect(0, y, w, 10);
      ctx.clip();
      ctx.fillStyle = "#111";
      ctx.fillRect(0, y, w, 10);
      ctx.fillStyle = "#ffb000";
      for (let x = -40 + (t * 20) % 40; x < w; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, y + 10);
        ctx.lineTo(x + 10, y + 10);
        ctx.lineTo(x + 20, y);
        ctx.lineTo(x + 10, y);
        ctx.fill();
      }
    }
    ctx.restore();

    // dark vignette
    const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.75);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,.7)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const visible = !authView.hidden;
    canvas.style.display = visible ? "block" : "none";
    if (!visible) return;
    // Reduced motion: redraw only once a second.
    if (reduced && now - lastDraw < 1000) return;
    lastDraw = now;
    draw(now);
  }
  requestAnimationFrame(loop);
})();