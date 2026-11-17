/*
 * ZERO HOUR front end. The server owns every rule that matters (answers,
 * wires, battery, countdown, results). This file displays server state,
 * sends the player's actions and connects the canvas (game.js) to the
 * defuse panel.
 */

// ---------- elements ----------
const $ = (id) => document.getElementById(id);

const authView = $("authView");
const gameView = $("gameView");
const authForm = $("authForm");
const usernameInput = $("username");
const passwordInput = $("password");
const authSubmit = $("authSubmit");
const authMessage = $("authMessage");
const authHint = $("authHint");
const tabLogin = $("tabLogin");
const tabRegister = $("tabRegister");
const userLabel = $("userLabel");
const logoutButton = $("logoutButton");
const soundButton = $("soundButton");

const levelName = $("levelName");
const nearHint = $("nearHint");
const interactBtn = $("interactBtn");
const toast = $("toast");
const led = $("led");
const batteryText = $("batteryText");
const batteryFill = $("batteryFill");
const bombsText = $("bombsText");
const scoreText = $("scoreText");
const signalFill = $("signalFill");
const signalText = $("signalText");
const wxCity = $("wxCity");
const wxTemp = $("wxTemp");
const wxWind = $("wxWind");
const wxRain = $("wxRain");
const wxLight = $("wxLight");
const wxEffects = $("wxEffects");
const wxSource = $("wxSource");
const rankText = $("rankText");
const rankBarFill = $("rankBarFill");
const rankNext = $("rankNext");
const starsText = $("starsText");
const wonText = $("wonText");
const bestText = $("bestText");
const netlog = $("netlog");
const netlogEmpty = $("netlogEmpty");

const overlay = $("overlay");
const overlayBox = $("overlayBox");
const overlayTag = $("overlayTag");
const overlayTitle = $("overlayTitle");
const overlayText = $("overlayText");
const overlayStats = $("overlayStats");
const overlayButton = $("overlayButton");

const panel = $("panel");
const panelTitle = $("panelTitle");
const panelTimer = $("panelTimer");
const panelPrompt = $("panelPrompt");
const panelHint = $("panelHint");
const panelImage = $("panelImage");
const panelLoading = $("panelLoading");
const wiresBox = $("wires");
const panelMsg = $("panelMsg");
const panelLeave = $("panelLeave");

// ---------- state ----------
let authMode = "login";
let profile = null;
let mission = null;       // the last state the server sent
let endsAt = null;        // performance.now() value when the countdown hits 0
let syncing = false;      // true while we are asking the server about a timeout
let nearBomb = null;
let panelBomb = null;     // the bomb whose panel is open
let panelEndsAt = null;
let panelTimerId = null;
let panelAutoId = null;
let panelBusy = false;
let toastId = null;
let lastUrgentSecond = null;

// ---------- helpers ----------
function makeEl(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text; // textContent: never HTML
  return element;
}

// One helper for all server calls. Throws an Error with a .status field.
async function callApi(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });

  let data = {};
  try {
    data = await response.json();
  } catch (e) {
    // no JSON body
  }

  if (!response.ok) {
    // Session expired or not logged in: back to the login screen.
    if (response.status === 401 && !path.startsWith("/api/auth/")) showAuth();
    const err = new Error(data.error || "Request failed.");
    err.status = response.status;
    throw err;
  }
  return data;
}

function showToast(text, kind = "") {
  clearTimeout(toastId);
  toast.textContent = text;
  toast.className = `toast ${kind}`;
  toast.hidden = false;
  toastId = setTimeout(() => { toast.hidden = true; }, 3200);
}

function formatClock(ms) {
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

// ---------- network log panel ----------
let netlogLastId = 0;
let netlogTimer = null;

function appendLogLine(entry) {
  netlogEmpty.hidden = true;
  const line = makeEl("div", `log-line ${entry.ok ? "ok" : "bad"}`);
  line.append(
    makeEl("span", "t", new Date(entry.time).toLocaleTimeString([], { hour12: false }) + " "),
    makeEl("span", "", `${entry.label} `),
    makeEl("span", "s", `${entry.status} `),
    makeEl("span", "t", `${entry.ms}ms`)
  );
  netlog.append(line);
  while (netlog.querySelectorAll(".log-line").length > 40) {
    netlog.querySelector(".log-line").remove();
  }
  netlog.scrollTop = netlog.scrollHeight;
}

async function pollNetlog() {
  try {
    const data = await callApi(`/api/netlog?after=${netlogLastId}`);
    for (const entry of data.entries) {
      appendLogLine(entry);
      netlogLastId = Math.max(netlogLastId, entry.id);
    }
  } catch (err) {
    // the log is a nice-to-have
  }
}

function startNetlog() {
  stopNetlog();
  pollNetlog();
  netlogTimer = setInterval(pollNetlog, 4000);
}

function stopNetlog() {
  clearInterval(netlogTimer);
  netlogTimer = null;
}

function renderDossier(profile) {
  rankText.textContent = profile.rank;
  rankBarFill.style.width = `${profile.rankProgress.percent}%`;
  rankNext.textContent = profile.rankProgress.next
    ? `${profile.rankProgress.completed} / ${profile.rankProgress.target} TO ${profile.rankProgress.next}`
    : "MAXIMUM RANK";
  starsText.textContent = `${profile.totalStars} / ${profile.maxStars}`;
  wonText.textContent = `${profile.stats.completed} / ${profile.stats.played}`;
  bestText.textContent = String(profile.stats.bestScore);
}

async function loadProfile() {
  try {
    profile = await callApi("/api/profile");
    renderDossier(profile);
    return true;
  } catch (err) {
    console.error("Dossier refresh failed:", err.message);
    return false;
  }
}

// ---------- overlay (briefing and result) ----------
function showOverlay({ tag, title, text, stats = [], kind = "", button, onButton }) {
  overlayBox.className = `overlay-box ${kind}`;
  overlayTag.textContent = tag;
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayButton.textContent = button;
  overlayButton.onclick = () => {
    overlay.hidden = true;
    onButton();
  };

  overlayStats.replaceChildren();
  overlayStats.hidden = stats.length === 0;
  for (const [label, value] of stats) {
    const box = makeEl("div", "stat");
    box.append(makeEl("div", "label", label), makeEl("div", "v", value));
    overlayStats.append(box);
  }
  overlay.hidden = false;
  overlayButton.focus();
}

function showBriefing(title = "MISSION BRIEFING", text) {
  showOverlay({
    tag: "INCOMING TRANSMISSION",
    title,
    text:
      text ||
      "Bombs are hidden inside the AquaCore building. Drive the robot with WASD, " +
      "follow the detector beeps, press E at a bomb, scan it and cut the right wire. " +
      "Defuse them all before the countdown ends.",
    button: "START MISSION",
    onButton: startMission
  });
}

// ---------- HUD ----------
function signalLabel(signal) {
  if (signal <= 0) return "NO SIGNAL";
  if (signal < 0.35) return "WEAK SIGNAL";
  if (signal < 0.7) return "STRONG SIGNAL";
  return "CRITICAL: BOMB NEARBY";
}

// Draw the weather card from what the server sent (textContent only).
function renderWeather(conditions) {
  if (!conditions) return;
  const w = conditions.weather;
  wxCity.textContent = conditions.city.toUpperCase();
  wxTemp.textContent = w ? `${w.temperature.toFixed(1)} °C` : "N/A";
  wxWind.textContent = w ? `${w.wind.toFixed(0)} km/h` : "N/A";
  wxRain.textContent = w ? `${w.precipitation.toFixed(1)} mm` : "N/A";
  wxLight.textContent = w ? (w.isDay ? "DAY" : "NIGHT") : "N/A";

  wxEffects.replaceChildren();
  if (conditions.effects.length === 0) {
    wxEffects.append(makeEl("div", "wx-chip calm", "NO WEATHER EFFECTS"));
  }
  for (const effect of conditions.effects) {
    wxEffects.append(makeEl("div", "wx-chip", effect.text));
  }

  const sources = {
    live: "LIVE DATA FROM OPEN-METEO",
    cache: "RECENT DATA (CACHED)",
    fallback: "WEATHER OFFLINE: NEUTRAL CONDITIONS"
  };
  wxSource.textContent = sources[conditions.source] || "";
  wxSource.className = `label wx-source ${conditions.source === "fallback" ? "fallback" : "live"}`;
}

function renderHud(state) {
  levelName.textContent = `LEVEL ${state.level.id}: ${state.level.name.toUpperCase()}`;
  renderWeather(state.conditions);
  batteryText.textContent = `${state.battery}%`;
  batteryFill.style.width = `${state.battery}%`;
  batteryFill.style.background = state.battery <= 40 ? "var(--red)" : "var(--green)";
  bombsText.textContent = `${state.defusedCount} / ${state.totalBombs}`;
  scoreText.textContent = state.score;
}

function tickClock() {
  if (endsAt === null || !mission || mission.status !== "active") return;
  const left = Math.max(0, endsAt - performance.now());
  led.textContent = formatClock(left);

  const urgent = left > 0 && left <= 10000;
  led.classList.toggle("urgent", urgent);
  if (urgent) {
    const second = Math.ceil(left / 1000);
    if (second !== lastUrgentSecond) {
      lastUrgentSecond = second;
      Sound.play("urgent");
    }
  }

  // Time is up on the display: ask the server, which decides.
  if (left === 0 && !syncing) {
    syncing = true;
    setTimeout(syncMission, 500);
  }
}
setInterval(tickClock, 100);

// ---------- applying server state ----------
function handleState(state) {
  mission = state;
  renderHud(state);
  Game.update(state);

  if (state.status === "active") {
    endsAt = performance.now() + state.remainingMs;
  } else {
    endsAt = null;
    endMission(state);
  }
}

async function syncMission() {
  try {
    handleState(await callApi("/api/missions/current"));
  } catch (err) {
    // ignore: the next action will resync
  } finally {
    syncing = false;
  }
}

function endMission(state) {
  closePanel();
  Game.setFrozen(true);
  led.classList.remove("urgent");
  led.textContent = "0:00.0";

  if (state.status === "completed") {
    Sound.play("win");
    showOverlay({
      tag: "MISSION COMPLETE",
      title: "BUILDING SAFE",
      kind: "win",
      text: "Every bomb is defused. Outstanding work, operator.",
      stats: [
        ["SCORE", String(state.score)],
        ["STARS", "★".repeat(state.stars) + "☆".repeat(3 - state.stars)],
        ["BATTERY", `${state.battery}%`]
      ],
      button: "NEW MISSION",
      onButton: startMission
    });
  } else {
    Sound.play("alarm");
    showOverlay({
      tag: "MISSION FAILED",
      title: "DETONATION",
      kind: "fail",
      text:
        state.battery <= 0
          ? "The robot's battery died before the job was done."
          : "The countdown reached zero.",
      stats: [
        ["DEFUSED", `${state.defusedCount} / ${state.totalBombs}`],
        ["BATTERY", `${state.battery}%`]
      ],
      button: "TRY AGAIN",
      onButton: startMission
    });
  }
}

// ---------- missions ----------
async function startMission() {
  try {
    loadProfile();
    const state = await callApi("/api/missions", {
      method: "POST",
      body: JSON.stringify({ level: 1 })
    });
    syncing = false;
    lastUrgentSecond = null;
    Game.setup(state);
    handleState(state);
    showToast("MISSION STARTED. FIND THE BOMBS.", "good");
  } catch (err) {
    showBriefing("COULD NOT START", err.message);
  }
}

// Called after login or page load: resume an active mission, or brief.
async function enterGame(username) {
  authView.hidden = true;
  gameView.hidden = false;
  userLabel.textContent = `OPERATOR: ${username.toUpperCase()}`;
  userLabel.hidden = false;
  logoutButton.hidden = false;
  startNetlog();

  try {
    const state = await callApi("/api/missions/current");
    if (state.status === "active") {
      Game.setup(state);
      handleState(state);
      showToast("MISSION RESUMED. THE ROBOT IS BACK AT THE START.");
      return;
    }
  } catch (err) {
    if (err.status !== 404) {
      showBriefing("COULD NOT LOAD", err.message);
      return;
    }
  }
  // No active mission: show the map once (level 1 preview) and brief.
  showBriefing();
}

// ---------- detector and interaction (events from game.js) ----------
Game.on("signal", (signal) => {
  signalFill.style.width = `${Math.round(signal * 100)}%`;
  signalText.textContent = signalLabel(signal);
});

Game.on("near", (bomb) => {
  nearBomb = bomb;
  interactBtn.hidden = !bomb;
  nearHint.textContent = bomb ? `BOMB ${bomb.id} IN RANGE: PRESS E` : "DRIVE: WASD / ARROWS";
});

Game.on("interact", (bomb) => openPanel(bomb));
interactBtn.addEventListener("click", () => nearBomb && openPanel(nearBomb));

// ---------- defuse panel ----------
async function openPanel(bomb) {
  if (panelBusy || !mission || mission.status !== "active") return;
  panelBusy = true;
  try {
    const data = await callApi(`/api/missions/current/bombs/${bomb.id}/open`, {
      method: "POST"
    });
    handleState(data);
    if (mission.status === "active") showPanel(data.panel);
  } catch (err) {
    showToast(err.message, "bad");
    if (err.status === 409) syncMission();
  } finally {
    panelBusy = false;
  }
}

function showPanel(data) {
  panelBomb = { id: data.bombId };
  Game.setFrozen(true);
  Sound.play("click");

  panelTitle.textContent = `BOMB ${data.bombId} · ${data.module.label} ${data.stage}/${data.totalStages}`;
  panelPrompt.textContent = data.module.prompt;
  panelHint.textContent = data.module.hint;
  panelMsg.textContent = "";
  panelMsg.className = "panel-msg";
  panelTimer.textContent = `${data.timeLimitSec}s`;

  // Build the wire buttons from what the server says is available.
  wiresBox.replaceChildren();
  for (const option of data.module.input.options) {
    const button = makeEl("button", `wire wire-${option.color}`);
    button.type = "button";
    button.disabled = true; // enabled once the scan is visible
    button.append(makeEl("span", "", option.color.toUpperCase()));
    button.addEventListener("click", () => submitWire(option.index));
    wiresBox.append(button);
  }

  // The server starts the scan clock when the image is first served.
  panelImage.hidden = true;
  panelLoading.textContent = "SCANNING...";
  panelImage.onload = () => {
    panelImage.hidden = false;
    for (const button of wiresBox.querySelectorAll("button")) button.disabled = false;
    // Re-opened panel: the server tells us how much time is really left.
    const remaining = data.remainingMs !== null ? data.remainingMs : data.timeLimitSec * 1000;
    startPanelTimer(remaining);
  };
  panelImage.onerror = () => {
    panelLoading.textContent = "SCAN FAILED. LEAVE AND TRY AGAIN.";
  };
  panelImage.src = data.puzzle.imageUrl;
  panel.hidden = false;
}

function stopPanelTimer() {
  clearInterval(panelTimerId);
  clearTimeout(panelAutoId);
  panelTimerId = null;
  panelAutoId = null;
  panelEndsAt = null;
}

// Display-only countdown for this panel. The server decides on timeouts.
function startPanelTimer(remainingMs) {
  stopPanelTimer();
  panelEndsAt = performance.now() + remainingMs;

  panelTimerId = setInterval(() => {
    const left = Math.max(0, panelEndsAt - performance.now());
    panelTimer.textContent = `${(left / 1000).toFixed(1)}s`;

    if (left === 0) {
      clearInterval(panelTimerId);
      panelTimerId = null;
      for (const button of wiresBox.querySelectorAll("button")) button.disabled = true;
      panelMsg.textContent = "TIME'S UP. THE BOMB IS REACTING...";
      panelMsg.className = "panel-msg error";
      // After the server's grace period, any answer counts as a timeout.
      panelAutoId = setTimeout(() => submitWire(0), 1300);
    }
  }, 100);
}

function closePanel() {
  stopPanelTimer();
  panel.hidden = true;
  panelImage.onload = null;
  panelImage.onerror = null;
  panelImage.removeAttribute("src");
  panelBomb = null;
  if (mission && mission.status === "active") Game.setFrozen(false);
}

async function submitWire(index) {
  if (!panelBomb || panelBusy) return;
  panelBusy = true;
  const bomb = panelBomb;
  stopPanelTimer();
  for (const button of wiresBox.querySelectorAll("button")) button.disabled = true;
  Sound.play("cut");

  try {
    const data = await callApi(`/api/missions/current/bombs/${bomb.id}/defuse`, {
      method: "POST",
      body: JSON.stringify({ answer: index })
    });
    closePanel();
    handleState(data);

    if (data.status !== "active") return; // the result screen takes over

    if (data.bombDefused) {
      Sound.play("defused");
      showToast(`BOMB ${bomb.id} DEFUSED`, "good");
    } else if (data.stageCleared) {
      Sound.play("defused");
      showToast("MODULE CLEARED. NEXT MODULE...", "good");
      panelBusy = false;
      openPanel(bomb);
    } else {
      Sound.play("wrong");
      const m = data.conditions.modifiers;
      showToast(
        (data.timedOut ? "PANEL TIMED OUT" : "WRONG ANSWER") +
          `: -${m.timePenaltySec} s, -${m.batteryPenalty}% BATTERY. PRESS E TO RESCAN.`,
        "bad"
      );
    }
  } catch (err) {
    closePanel();
    showToast(err.message, "bad");
    syncMission();
  } finally {
    panelBusy = false;
  }
}

// EVENTS: leaving the panel.
panelLeave.addEventListener("click", closePanel);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !panel.hidden) closePanel();
});

// ---------- login and register ----------
function showAuth() {
  stopNetlog();
  stopPanelTimer();
  Game.stop();
  mission = null;
  endsAt = null;
  panel.hidden = true;
  overlay.hidden = true;
  authView.hidden = false;
  gameView.hidden = true;
  userLabel.hidden = true;
  logoutButton.hidden = true;
  passwordInput.value = "";
}

function setAuthMode(mode) {
  authMode = mode;
  tabLogin.classList.toggle("active", mode === "login");
  tabRegister.classList.toggle("active", mode === "register");
  authSubmit.textContent = mode === "login" ? "LOG IN" : "CREATE ACCOUNT";
  passwordInput.autocomplete = mode === "login" ? "current-password" : "new-password";
  authHint.textContent =
    mode === "register"
      ? "Codename: 3-20 letters, numbers or _. Password: 8-72 characters."
      : "";
  authMessage.textContent = "";
}

tabLogin.addEventListener("click", () => setAuthMode("login"));
tabRegister.addEventListener("click", () => setAuthMode("register"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  authMessage.textContent = "Authenticating...";
  authMessage.className = "";

  try {
    const data = await callApi(`/api/auth/${authMode}`, {
      method: "POST",
      body: JSON.stringify({
        username: usernameInput.value.trim(),
        password: passwordInput.value
      })
    });
    passwordInput.value = "";
    authMessage.textContent = "";
    await enterGame(data.username);
  } catch (err) {
    authMessage.textContent = err.message;
    authMessage.className = "error";
  } finally {
    authSubmit.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await callApi("/api/auth/logout", { method: "POST" });
  } catch (err) {
    // show the login screen anyway
  }
  showAuth();
});

// ---------- sound button ----------
function drawSoundButton() {
  soundButton.textContent = Sound.isEnabled() ? "SOUND ON" : "SOUND OFF";
}
soundButton.addEventListener("click", () => {
  Sound.setEnabled(!Sound.isEnabled());
  drawSoundButton();
  Sound.play("click");
});
drawSoundButton();

// ---------- start-up: are we already logged in? ----------
async function start() {
  setAuthMode("login");
  try {
    const me = await callApi("/api/auth/me");
    await enterGame(me.username);
  } catch (err) {
    showAuth();
  }
}

start();