/*
 * Listener: keeps the most recent external API calls for the log panel.
 * It stores only what the event carries: label, status and time.
 * Written with Claude assistance; reviewed by me.
 */

const { EVENTS, subscribe } = require("../events/eventBus");

const MAX_ENTRIES = 30;
const entries = [];
let nextId = 1;

function register() {
  subscribe(EVENTS.API_CALL, (payload) => {
    entries.push({
      id: nextId++,
      time: payload.timestamp,
      label: payload.label,
      status: payload.status,
      ok: payload.ok,
      ms: payload.ms
    });
    if (entries.length > MAX_ENTRIES) entries.shift();
  });
}

// Entries newer than the given id (the page remembers the last id it saw).
function getSince(afterId = 0) {
  return entries.filter((entry) => entry.id > afterId);
}

module.exports = { register, getSince };