/*
 * Registry of defuse modules. To add a module: create a file, register it
 * here. Nothing else needs to change.
 * Written with Claude assistance; reviewed by me.
 */

const wire = require("./wire");
const keypad = require("./keypad");
const cooling = require("./cooling");

const registry = new Map(
  [wire, keypad, cooling].map((type) => [type.id, type])
);

function get(id) {
  const type = registry.get(id);
  if (!type) throw new Error(`Unknown defuse module: ${id}`);
  return type;
}

function ids() {
  return [...registry.keys()];
}

module.exports = { get, ids };