/*
 * Listener: prints every game event to the terminal.
 * Useful for debugging and for demonstrating events in the video.
 */

const { EVENTS, subscribe } = require("../events/eventBus");

function register() {
  for (const eventName of Object.values(EVENTS)) {
    subscribe(eventName, (payload) => {
      console.log(`[EVENT] ${eventName}`, JSON.stringify(payload));
    });
  }
}

module.exports = { register };