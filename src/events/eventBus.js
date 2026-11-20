/*
 * Central event bus (Node's built-in EventEmitter).
 * Modules announce facts here; other modules subscribe to react.
 */

const { EventEmitter } = require("events");

const bus = new EventEmitter();

// One list of event names, so we never mistype a string.
const EVENTS = Object.freeze({
  PUZZLE_ISSUED: "puzzle.issued",
  API_CALL: "api.call",
  API_FAILED: "api.failed",
  WEATHER_UPDATED: "weather.updated",
  WEATHER_FAILED: "weather.failed",
  ANSWER_SUBMITTED: "answer.submitted",
  ANSWER_CORRECT: "answer.correct",
  ANSWER_WRONG: "answer.wrong",
  NODE_STARTED: "panel.started",
  MISSION_STARTED: "mission.started",
  BOMB_DEFUSED: "bomb.defused",
  DEFUSE_FAILED: "defuse.failed",
  MISSION_COMPLETED: "mission.completed",
  MISSION_FAILED: "mission.failed",
  CAMPAIGN_STARTED: "campaign.started",
  CAMPAIGN_STAGE_STARTED: "campaign.stage_started",
  CAMPAIGN_COMPLETED: "campaign.completed",
  CAMPAIGN_FAILED: "campaign.failed",
  USER_REGISTERED: "user.registered",
  LOGIN_SUCCEEDED: "login.succeeded",
  LOGIN_FAILED: "login.failed",
  ACCOUNT_LOCKED: "account.locked",
  LOGOUT: "user.logout"
});

// Emit an event with a payload object.
function emit(eventName, payload = {}) {
  bus.emit(eventName, { ...payload, timestamp: new Date().toISOString() });
}

// Subscribe a handler. If a handler crashes, catch it so one broken
// listener cannot break the code that emitted the event.
function subscribe(eventName, handler) {
  bus.on(eventName, (payload) => {
    try {
      handler(payload);
    } catch (err) {
      console.error(`Listener error for "${eventName}":`, err.message);
    }
  });
}

module.exports = { EVENTS, emit, subscribe };