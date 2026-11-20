# Design decisions

## Overview
Browser (vanilla JS and canvas) <-> Express server <-> SQLite, and Express
<-> two external APIs (Fish Game API, Open-Meteo). The server owns every
rule that matters (answers, countdown, battery, results, campaign progress).
The browser moves the robot, draws, and displays server state.

    Browser -> middleware -> routes -> services -> repositories -> SQLite
                                         |-> Fish Game API
                                         |-> Open-Meteo API
                          event bus -> listeners (terminal log, API log panel)

## The game loop
Start a campaign, clear four sectors (each in a different climate), win.
A sector is one "mission": find every bomb and defuse it through a panel.
The campaign sits above missions, so a finished campaign is the unit of
progress (rank, best score, rating).

## Theme 1: Low coupling and high cohesion

**Where:** `src/` is split into routes (HTTP only), services (rules only),
repositories (SQL only), middleware, listeners and defuse modules.

**Decisions**
- `FishApiClient` and `WeatherClient` are the only files that know their
  external API exists. If an API changes, one file changes.
- Each defuse module has the same shape (id, label, prompt, hint,
  timeLimitSec, input, correctAnswer). `MissionService` never checks a
  module's name, so adding a module is a new file plus one registry line
  (strategy pattern). `PuzzleService` also only needs that shape, so it
  stores and checks puzzles for any module.
- `MissionScore`, `CampaignScore` and `WeatherRules` are pure functions, so
  they are tested with no setup.
- `CampaignService` sits above `MissionService` and does not change how a
  sector works.

**Alternatives considered**
- One big server file: no clear responsibilities, hard to test.
- A big if/else on module names: every new module edits the core rules.
- A framework such as NestJS: hides the structure I need to explain.

**Limits:** services call each other directly, so coupling is lower, not zero.

## Theme 2: Event-driven programming

**Where:** `src/events/eventBus.js` (Node EventEmitter), emitters in the
services and API clients, listeners in `src/listeners/`. Browser:
`addEventListener` handlers and the game canvas callbacks.

**Server events:** puzzle.issued, api.call, api.failed, answer.*,
panel.started, mission.started, bomb.defused, defuse.failed,
mission.completed, mission.failed, campaign.started,
campaign.stage_started, campaign.completed, campaign.failed,
weather.updated, weather.failed, user.registered, login.succeeded,
login.failed, account.locked, user.logout.

**Decisions**
- Emitters announce facts and do not know who listens. The API log panel was
  added without editing either API client.
- Event names live in one frozen `EVENTS` object, so a typo cannot silently
  break a subscription.
- `subscribe` wraps handlers in try/catch so a broken listener cannot crash
  the code that emitted the event.
- Decisions that need an immediate answer (is this answer correct? has time
  run out?) are direct calls. Events are for side effects.
- Timeouts and campaign status are checked lazily, when something happens
  (an answer, a refresh, the display reaching zero), instead of one timer per
  player.
- The canvas (`game.js`) raises events (near, signal, interact) and
  `app.js` decides what they mean, so the canvas never talks to the server.
- Browser events: key presses, button clicks, form submits, image load,
  timers. Effects (shake, sparks) only react to state the server returned.

**Alternatives considered**
- Direct calls into the logger: tight coupling.
- A message queue (RabbitMQ): overkill for one server.
- WebSockets for the API log: the page polls every 4 seconds instead.

**Limits:** EventEmitter is synchronous and in memory, so events do not
survive a restart and do not work across several servers.

## Theme 3: Interoperability

**Where:** `FishApiClient`, `WeatherClient`, `WeatherService`, `PuzzleService`.

**Fish Game API (puzzles)**
- HTTP GET `http://marcconrad.com/uob/fish/api.php?out=json` returns
  `{ question: <image url>, fish: n, chest: n }`, then a second GET fetches
  the image.
- **Finding:** the image URL's filename ends in the answer (for example
  `007x002` is chest 7, fish 2). The server downloads the image itself and
  serves it under a random ID, so the browser never sees the original URL,
  and the API log redacts the path.
- The API values become game rules computed on the server: fish mod 3 picks
  a wire, fish + chest is a code, chest is a coolant level. The answer is
  stored only in server memory, never in the database or sent to the browser.
- A prefetch buffer of 3 puzzles hides the API's delay, with a direct-call
  fallback. A puzzle's clock starts when its image is first served.

**Open-Meteo (weather)**
- HTTP GET `https://api.open-meteo.com/v1/forecast?...&current=temperature_2m,
  wind_speed_10m,precipitation,is_day`, JSON response.
- Each sector picks a random city of its climate from our own pool, so
  players cannot make the server call arbitrary URLs.
- The sector's climate guarantees its base effect, and the live weather adds
  to it. If Open-Meteo is down, the climate effect still applies and the game
  continues.
- Weather is cached for 10 minutes per city, and saved with the mission so a
  refresh cannot re-roll it.

**Both clients:** validate the JSON shape before trusting it, use a timeout,
turn every failure into one error class, and announce each call as an
`api.call` event shown in the API log panel.

**Alternatives considered**
- Calling the APIs from the browser: would expose the puzzle answer.
- `base64=yes` or `out=csv` for the Fish API: no benefit over JSON.
- Calling the weather API on every mission start: slower and impolite to a
  free service.

**Limits:** both APIs are free, "as is" services that could change or
disappear. The Fish API has no documented rate limit, so prefetching is small.

## Theme 4: Virtual identity

**Where:** `AuthService`, `authRoutes`, `requireLogin`, `rateLimiters`,
`userRepository`, session setup in `src/app.js`.

**Decisions**
- Passwords are hashed with bcrypt (cost 12, salt automatic), 8-72
  characters because bcrypt reads only 72 bytes.
- Server-side session: the cookie `zh.sid` holds only a random ID, set
  `httpOnly` (page JavaScript cannot read it) and `sameSite=lax`. The session
  ID is regenerated at login to prevent session fixation.
- Unknown user and wrong password return the same message, and a dummy hash
  check evens out the response time, so usernames cannot be discovered.
- Account lockout: 5 failed logins locks the account for 15 minutes.
  Per-IP rate limiting separately limits one machine trying many accounts.
- The user ID always comes from the session, never from the request.
- Campaigns, missions, rank and statistics belong to the account in SQLite.
- There is no endpoint to report a win: a sector is cleared only by
  defusing every bomb through the defuse endpoint, and the next sector can
  only be started once the current one is clear.
- `helmet` adds security headers, including a Content-Security-Policy, so the
  front-end JavaScript lives in separate files. History and log text is drawn
  with `textContent`, not `innerHTML`.

**Alternatives considered**
- JWT: stateless, but hard to revoke and the client holds the data.
- OAuth / social login: adds an external dependency outside the unit's scope.
- Argon2: newer than bcrypt, but needs a native build.

**Limits**
- Sessions and rate-limit counters are in memory, so a restart logs everyone out.
- The cookie is not `secure` because the game runs on plain HTTP locally.
- No password reset, email verification or two-factor authentication.

## Database
SQLite through better-sqlite3, in `data/zero-hour.sqlite`. Tables: `users`
(accounts and lockout counters), `campaigns` (status, stage, score, rating)
and `missions` (one row per sector: status, battery, penalties, defused
bombs, weather conditions, bomb layout seed). All SQL lives in the
repositories. Puzzle answers are never stored in the database. SQLite was
chosen because it needs no server and can be inspected easily; for many
concurrent users I would move to PostgreSQL.

## Server authority and its limits
The server owns answers, wires, the countdown (from `started_at` plus
penalties), battery, scores, the weather rules for penalties, and campaign
progress. The browser owns robot movement, the detector's feel, and the
visual weather. Robot movement is not verified by the server: streaming every
step would lag, and position never grants rewards. Rain, night and wind change
detector range, reveal radius and speed in the browser; cold and heat change
penalties on the server.

## Bomb layout
Bomb positions are random per sector, generated from a seed saved with the
mission, so a page refresh cannot re-roll the layout. Bombs always sit on
floor reachable from the start, away from the start and from each other.

## Testing
`npm test` runs automated tests for authentication and lockout, missions,
campaigns, scoring, climates and weather rules, the weather cache and
fallback, the defuse modules, level data and bomb layout, the city pool, the
prefetch buffer and the profile. Tests use an in-memory database and fake
API clients. Manual checks (documented in `docs/evidence/`) cover forged
requests, reading the network traffic, the account lockout and the rate limit.

## Front-end polish
- Sounds are synthesised with the Web Audio API: no audio files, no copyright
  questions, and the strict Content-Security-Policy still holds.
- The login background and the game visuals are drawn in code on a canvas.
- Effects respect `prefers-reduced-motion`.
