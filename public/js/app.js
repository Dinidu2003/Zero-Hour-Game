/*
 * ZERO HOUR front end. The server owns every rule that matters (answers,
 * wires, battery, countdown, campaign progress, results). This file
 * displays server state, sends the player's actions and connects the
 * canvas (game.js) to the defuse panel.
 * Written with Claude assistance; reviewed by me.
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
const stagePips = $("stagePips");
const stageText = $("stageText");
const batteryText = $("batteryText");
const batteryFill = $("batteryFill");
const bombsText = $("bombsText");
const scoreText = $("scoreText");
const signalFill = $("signalFill");
const signalText = $("signalText");
const netlog = $("netlog");
const netlogEmpty = $("netlogEmpty");

const rankText = $("rankText");
const rankBarFill = $("rankBarFill");
const rankNext = $("rankNext");
const starsText = $("starsText");
const wonText = $("wonText");
const bestText = $("bestText");

const wxCity = $("wxCity");
const wxTemp = $("wxTemp");
const wxWind = $("wxWind");
const wxRain = $("wxRain");
const wxLight = $("wxLight");
const wxEffects = $("wxEffects");
const wxSource = $("wxSource");

const overlay = $("overlay");
const overlayBox = $("overlayBox");
const overlayTag = $("overlayTag");
const overlayTitle = $("overlayTitle");
const overlayText = $("overlayText");
const overlayStats = $("overlayStats");
const overlayLevels = $("overlayLevels");
const overlayButton = $("overlayButton");

const panel = $("panel");
const panelTitle = $("panelTitle");
const panelTimer = $("panelTimer");
const panelPrompt = $("panelPrompt");
const panelHint = $("panelHint");
const panelImage = $("panelImage");
const panelLoading = $("panelLoading");
const wiresBox = $("wires");
const numberForm = $("numberForm");
const numberInput = $("numberInput");
const numberSubmit = $("numberSubmit");
const panelMsg = $("panelMsg");
const panelLeave = $("panelLeave");

// ---------- state ----------
let authMode = "login";
let mission = null;       // the last mission state the server sent
let profile = null;       // the last profile the server sent
let endsAt = null;        // performance.now() value when the countdown hits 0
let syncing = false;      // true while we ask the server about a timeout
let endedId = null;       // mission whose result screen was already shown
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

const starString = (n) => "★".repeat(n) + "☆".repeat(3 - n);

// ---------- network log panel (opened from the header) ----------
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

// ---------- dossier (rank and campaign statistics) ----------
function renderDossier(data) {
  rankText.textContent = data.rank;
  rankBarFill.style.width = `${data.rankProgress.percent}%`;
  rankNext.textContent = data.rankProgress.next
    ? `NEXT: ${data.rankProgress.next.toUpperCase()} · ${data.rankProgress.completed} / ${data.rankProgress.target} CAMPAIGNS`
    : "MAXIMUM RANK";
  starsText.textContent = `${data.stats.bestStars} / 3`;
  wonText.textContent = `${data.stats.completed} / ${data.stats.played}`;
  bestText.textContent = data.stats.bestScore;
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

// ---------- overlay (briefing, sector clear, results) ----------
function showOverlay({ tag, title, text, stats = [], kind = "", button, onButton }) {
  overlayBox.className = `overlay-box ${kind}`;
  overlayTag.textContent = tag;
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayLevels.hidden = true; // the old level list is no longer used

  overlayStats.replaceChildren();
  overlayStats.hidden = stats.length === 0;
  for (const [label, value] of stats) {
    const box = makeEl("div", "stat");
    box.append(makeEl("div", "label", label), makeEl("div", "v", value));
    overlayStats.append(box);
  }

  overlayButton.hidden = false;
  overlayButton.textContent = button;
  overlayButton.onclick = () => {
    overlay.hidden = true;
    onButton();
  };
  overlay.hidden = false;
  overlayButton.focus();
}

function showBriefing(title = "OPERATION ZERO HOUR", text) {
  showOverlay({
    tag: "INCOMING TRANSMISSION",
    title,
    text:
      text ||
      "AquaCore has planted bombs across four sectors, each in different weather. " +
      "Drive the robot with WASD, follow the detector, press E at a bomb, scan it " +
      "and solve its panel. Clear all four sectors to end the threat.",
    stats: [
      ["SECTORS", "4"],
      ["BOMBS", "2 · 3 · 4 · 5"],
      ["WEATHER", "LIVE"]
    ],
    button: "START CAMPAIGN",
    onButton: startCampaign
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
  const climate =
    conditions.climate && conditions.climate !== "normal"
      ? ` · ${conditions.climate.toUpperCase()}`
      : "";
  wxCity.textContent = conditions.city.toUpperCase() + climate;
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
    fallback: "WEATHER OFFLINE: SECTOR CLIMATE ONLY"
  };
  wxSource.textContent = sources[conditions.source] || "";
  wxSource.className = `label wx-source ${conditions.source === "fallback" ? "fallback" : "live"}`;
}

// The four sector markers in the Campaign card.
function renderCampaign(state) {
  const c = state.campaign;
  stagePips.replaceChildren();
  if (!c) {
    stageText.textContent = "-";
    return;
  }
  for (const pip of c.pips) {
    const el = makeEl("div", `pip ${pip.state}`);
    el.append(makeEl("span", "pip-n", String(pip.stage)), makeEl("span", "", pip.label));
    stagePips.append(el);
  }
  stageText.textContent = `CAMPAIGN SCORE ${c.score}`;
}

function renderHud(state) {
  const c = state.campaign;
  levelName.textContent = c
    ? `SECTOR ${c.stage}/${c.totalStages}: ${state.level.name.toUpperCase()} · ${c.climateLabel}`
    : `LEVEL ${state.level.id}: ${state.level.name.toUpperCase()}`;
  renderWeather(state.conditions);
  renderCampaign(state);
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

// A sector ended: show "sector clear", "campaign complete" or "failed".
async function endMission(state) {
  if (endedId === state.missionId) return; // already shown
  endedId = state.missionId;

  closePanel();
  Game.setFrozen(true);
  led.classList.remove("urgent");
  led.textContent = "0:00.0";

  const c = state.campaign;
  const campaignOver = Boolean(c) && c.status !== "active";
  const rankBefore = profile ? profile.rank : null;
  if (campaignOver) await loadProfile(); // stats and rank may have changed
  const rankUp =
    campaignOver && rankBefore && profile && profile.rank !== rankBefore
      ? ` RANK UP: ${profile.rank.toUpperCase()}!`
      : "";

  if (c && c.status === "completed") {
    Sound.play("win");
    showOverlay({
      tag: "CAMPAIGN COMPLETE",
      title: "BUILDING SAFE",
      kind: "win",
      text: `All ${c.totalStages} sectors are clear and every bomb is defused. Outstanding work, operator.${rankUp}`,
      stats: [
        ["CAMPAIGN SCORE", String(c.score)],
        ["RATING", starString(c.stars)],
        ["SECTORS", `${c.totalStages} / ${c.totalStages}`]
      ],
      button: "PLAY AGAIN",
      onButton: startCampaign
    });
  } else if (state.status === "completed") {
    Sound.play("defused");
    showOverlay({
      tag: `SECTOR ${c ? c.stage : ""} CLEAR`,
      title: "SECTOR SAFE",
      kind: "win",
      text: c && c.nextClimate
        ? `Next sector: ${c.nextClimate}. The robot recharges before it deploys.`
        : "Sector clear.",
      stats: [
        ["SECTOR SCORE", String(state.score)],
        ["STARS", starString(state.stars)],
        ["BATTERY", `${state.battery}%`]
      ],
      button: "NEXT SECTOR",
      onButton: nextStage
    });
  } else {
    Sound.play("alarm");
    showOverlay({
      tag: "CAMPAIGN FAILED",
      title: "DETONATION",
      kind: "fail",
      text:
        state.battery <= 0
          ? "The robot's battery died before the sector was clear."
          : "The countdown reached zero.",
      stats: [
        ["SECTOR REACHED", `${c ? c.stage : 1} / ${c ? c.totalStages : 4}`],
        ["DEFUSED", `${state.defusedCount} / ${state.totalBombs}`],
        ["BATTERY", `${state.battery}%`]
      ],
      button: "RESTART CAMPAIGN",
      onButton: startCampaign
    });
  }
}

// ---------- campaign actions ----------
function beginSectorUI(state) {
  syncing = false;
  lastUrgentSecond = null;
  Game.setup(state);
  handleState(state);
}

async function startCampaign() {
  try {
    const state = await callApi("/api/campaign/start", { method: "POST" });
    beginSectorUI(state);
    showToast(`SECTOR 1: ${state.campaign.climateLabel}. FIND THE BOMBS.`, "good");
  } catch (err) {
    showOverlay({
      tag: "COULD NOT START",
      title: "ERROR",
      text: err.message,
      button: "TRY AGAIN",
      onButton: startCampaign
    });
  }
}

async function nextStage() {
  try {
    const state = await callApi("/api/campaign/next", { method: "POST" });
    beginSectorUI(state);
    showToast(`SECTOR ${state.campaign.stage}: ${state.campaign.climateLabel}`, "good");
  } catch (err) {
    showOverlay({
      tag: "COULD NOT CONTINUE",
      title: "ERROR",
      text: err.message,
      button: "TRY AGAIN",
      onButton: nextStage
    });
  }
}

// Called after login or page load: resume the campaign, or brief.
async function enterGame(username) {
  authView.hidden = true;
  gameView.hidden = false;
  userLabel.textContent = `OPERATOR: ${username.toUpperCase()}`;
  userLabel.hidden = false;
  logoutButton.hidden = false;
  startNetlog();
  loadProfile();

  try {
    const state = await callApi("/api/missions/current");
    const c = state.campaign;
    const running = c && c.status === "active";
    if (running && (state.status === "active" || state.status === "completed")) {
      Game.setup(state);
      handleState(state); // a cleared sector shows its "next sector" screen
      if (state.status === "active") {
        showToast("CAMPAIGN RESUMED. THE ROBOT IS BACK AT THE START.");
      }
      return;
    }
  } catch (err) {
    if (err.status !== 404) {
      showBriefing("COULD NOT LOAD", err.message);
      return;
    }
  }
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

function setPanelInputsEnabled(enabled) {
  for (const button of wiresBox.querySelectorAll("button")) button.disabled = !enabled;
  numberInput.disabled = !enabled;
  numberSubmit.disabled = !enabled;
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

  // Build the input the server says this module uses.
  wiresBox.replaceChildren();
  const isWires = data.module.input.type === "wires";
  wiresBox.hidden = !isWires;
  numberForm.hidden = isWires;
  numberInput.value = "";

  if (isWires) {
    for (const option of data.module.input.options) {
      const button = makeEl("button", `wire wire-${option.color}`);
      button.type = "button";
      button.append(makeEl("span", "", option.color.toUpperCase()));
      button.addEventListener("click", () => submitAnswer(option.index));
      wiresBox.append(button);
    }
  }
  setPanelInputsEnabled(false); // enabled once the scan is visible

  // The server starts the scan clock when the image is first served.
  panelImage.hidden = true;
  panelLoading.textContent = "SCANNING...";
  panelImage.onload = () => {
    panelImage.hidden = false;
    setPanelInputsEnabled(true);
    if (!isWires) numberInput.focus();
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
      setPanelInputsEnabled(false);
      panelMsg.textContent = "TIME'S UP. THE BOMB IS REACTING...";
      panelMsg.className = "panel-msg error";
      // After the server's grace period, any answer counts as a timeout.
      panelAutoId = setTimeout(() => submitAnswer(0), 1300);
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

// One function for every module: a wire index or a typed number.
async function submitAnswer(value) {
  if (!panelBomb || panelBusy) return;
  panelBusy = true;
  const bomb = panelBomb;
  stopPanelTimer();
  setPanelInputsEnabled(false);
  Sound.play("cut");

  try {
    const data = await callApi(`/api/missions/current/bombs/${bomb.id}/defuse`, {
      method: "POST",
      body: JSON.stringify({ answer: value })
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

// EVENTS: typed code, and leaving the panel.
numberForm.addEventListener("submit", (event) => {
  event.preventDefault();
  submitAnswer(Number(numberInput.value));
});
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
  profile = null;
  endsAt = null;
  endedId = null;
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