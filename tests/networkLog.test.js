/*
 * Tests for the network log listener.
 * Written with Claude assistance; reviewed by me.
 */

const { test } = require("node:test");
const assert = require("node:assert/strict");
const networkLog = require("../src/listeners/networkLog");
const { EVENTS, emit } = require("../src/events/eventBus");

networkLog.register();

test("api.call events are recorded with label, status and time only", () => {
  emit(EVENTS.API_CALL, { label: "GET example [path redacted]", status: 200, ok: true, ms: 120 });

  const entry = networkLog.getSince(0).at(-1);
  assert.equal(entry.label, "GET example [path redacted]");
  assert.equal(entry.status, 200);
  assert.deepEqual(Object.keys(entry).sort(), ["id", "label", "ms", "ok", "status", "time"]);
});

test("getSince returns only entries newer than the given id", () => {
  emit(EVENTS.API_CALL, { label: "first", status: 200, ok: true, ms: 1 });
  const lastSeen = networkLog.getSince(0).at(-1).id;
  emit(EVENTS.API_CALL, { label: "second", status: 500, ok: false, ms: 2 });

  const fresh = networkLog.getSince(lastSeen);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].label, "second");
});