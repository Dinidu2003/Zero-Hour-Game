/*
 * Interoperability layer: the ONLY module that talks to the external
 * Fish Game API. Everything else uses the clean object it returns.
 * Every external call is announced as an "api.call" event (label, status
 * and time only; never the URL or the answer).
 * Written with Claude assistance; reviewed by me.
 */

const config = require("../config");
const { EVENTS, emit } = require("../events/eventBus");

// A custom error type lets other modules tell "the external API failed"
// apart from "my own code has a bug".
class FishApiError extends Error {}

// Fetch a URL with a timeout. Any failure becomes a FishApiError.
// "label" is a safe description for the log. The real image URL is never
// used as a label because it contains the answer.
async function fetchChecked(url, label) {
  const started = Date.now();
  let response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(config.API_TIMEOUT_MS)
    });
  } catch (err) {
    emit(EVENTS.API_CALL, { label, status: "ERR", ok: false, ms: Date.now() - started });
    throw new FishApiError(`Network error: ${err.message}`);
  }

  emit(EVENTS.API_CALL, {
    label,
    status: response.status,
    ok: response.ok,
    ms: Date.now() - started
  });

  if (!response.ok) {
    throw new FishApiError(`HTTP ${response.status} from external service`);
  }
  return response;
}

// Get one puzzle. Returns { fish, chest, image, contentType }.
async function fetchPuzzle() {
  // 1. Ask the API for a puzzle (JSON).
  const apiResponse = await fetchChecked(
    config.FISH_API_URL,
    "GET marcconrad.com/uob/fish/api.php?out=json"
  );

  let data;
  try {
    data = await apiResponse.json();
  } catch (err) {
    throw new FishApiError("API did not return valid JSON");
  }

  // 2. Validate the shape of the data before trusting it.
  if (
    typeof data.question !== "string" ||
    !Number.isInteger(data.fish) ||
    !Number.isInteger(data.chest)
  ) {
    throw new FishApiError("API returned unexpected data");
  }

  // 3. Download the image ourselves, because the image URL leaks the answer
  //    (its filename ends in e.g. 007x002 = chest 7, fish 2).
  const imageResponse = await fetchChecked(
    data.question,
    "GET capture image [path redacted]"
  );
  const image = Buffer.from(await imageResponse.arrayBuffer());
  const contentType = imageResponse.headers.get("content-type") || "image/png";

  // 4. Return a clean internal object. The URL is deliberately dropped.
  return { fish: data.fish, chest: data.chest, image, contentType };
}

module.exports = { fetchPuzzle, FishApiError };