/*
 * Puzzle logic: stores issued puzzles and validates answers.
 * Records when each puzzle's clock started (first image serve) and keeps a
 * small buffer of pre-fetched puzzles so players don't wait for the API.
 * Announces what happened through the event bus; does not know who listens.
 * Written with Claude assistance; reviewed by me.
 */

const { randomUUID } = require("crypto");
const fishApi = require("./FishApiClient");
const config = require("../config");
const { EVENTS, emit } = require("../events/eventBus");

// puzzleId -> { solution, image, contentType, createdAt, limitMs, startedAt }
const activePuzzles = new Map();

// --- Prefetch buffer ---
// Raw puzzles from the API, not yet tied to a puzzle type or a player.
const buffer = [];
let inFlight = 0;
let prefetchOn = false;

function dropStale() {
  const now = Date.now();
  while (buffer.length > 0 && now - buffer[0].fetchedAt > config.PREFETCH_MAX_AGE_MS) {
    buffer.shift();
  }
}

// Top the buffer up in the background. Failures are ignored here:
// FishApiClient already announced them, and the next refill tries again.
function refill() {
  if (!prefetchOn) return;
  dropStale();
  while (buffer.length + inFlight < config.PREFETCH_SIZE) {
    inFlight += 1;
    fishApi
      .fetchPuzzle()
      .then((puzzle) => buffer.push({ ...puzzle, fetchedAt: Date.now() }))
      .catch(() => {})
      .finally(() => { inFlight -= 1; });
  }
}

// Start prefetching. Called once when the app starts (not on import,
// so tests never touch the network by accident).
function warmUp() {
  if (prefetchOn) return;
  prefetchOn = true;
  refill();
  setInterval(refill, 30 * 1000).unref(); // retry if the API was down
}

function takePrefetched() {
  dropStale();
  const puzzle = buffer.shift() || null;
  refill();
  return puzzle;
}

// Fetches a puzzle and stores the correct answer for the given puzzle type.
// The type decides how the API values become the answer (correctAnswer).
async function createPuzzle(puzzleType) {
  let fetched = takePrefetched();

  if (!fetched) {
    try {
      fetched = await fishApi.fetchPuzzle();
    } catch (err) {
      emit(EVENTS.API_FAILED, { reason: err.message });
      throw err; // the route decides what the user sees
    }
  }

  const puzzleId = randomUUID();
  activePuzzles.set(puzzleId, {
    solution: puzzleType.correctAnswer(fetched),
    image: fetched.image,
    contentType: fetched.contentType,
    createdAt: Date.now(),
    limitMs: puzzleType.timeLimitSec * 1000,
    startedAt: null // the clock starts when the image is first served
  });

  // The event carries the type, never the answer.
  emit(EVENTS.PUZZLE_ISSUED, { puzzleId, puzzleType: puzzleType.id });
  return { puzzleId };
}

// Returns the image. The FIRST time it is served, the clock starts.
// Later requests (for example a page refresh) do not restart it.
function getImage(puzzleId) {
  const puzzle = activePuzzles.get(puzzleId);
  if (!puzzle) return null;

  if (puzzle.startedAt === null) {
    puzzle.startedAt = Date.now();
    emit(EVENTS.NODE_STARTED, { puzzleId, limitSec: puzzle.limitMs / 1000 });
  }
  return { image: puzzle.image, contentType: puzzle.contentType };
}

// Timing facts for a puzzle, or null if it doesn't exist.
function getTiming(puzzleId) {
  const puzzle = activePuzzles.get(puzzleId);
  if (!puzzle) return null;
  return { startedAt: puzzle.startedAt, limitMs: puzzle.limitMs };
}

function exists(puzzleId) {
  return activePuzzles.has(puzzleId);
}

// Throw a puzzle away without answering it (used on timeout).
function discard(puzzleId) {
  activePuzzles.delete(puzzleId);
}

// A puzzle can only be attempted once.
function checkAnswer(puzzleId, answer) {
  const puzzle = activePuzzles.get(puzzleId);
  if (!puzzle) return { found: false };

  activePuzzles.delete(puzzleId);
  const correct = answer === puzzle.solution;

  emit(EVENTS.ANSWER_SUBMITTED, { puzzleId, correct });
  emit(correct ? EVENTS.ANSWER_CORRECT : EVENTS.ANSWER_WRONG, { puzzleId });

  return { found: true, correct };
}

// Remove puzzles nobody answered, so memory doesn't grow forever.
function purgeExpired() {
  const now = Date.now();
  for (const [id, puzzle] of activePuzzles) {
    if (now - puzzle.createdAt > config.PUZZLE_TTL_MS) activePuzzles.delete(id);
  }
}
setInterval(purgeExpired, 60 * 1000).unref();

module.exports = {
  createPuzzle,
  getImage,
  getTiming,
  exists,
  discard,
  checkAnswer,
  warmUp
};