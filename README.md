# ZERO HOUR

**Find the bombs. Solve the panels. Get your robot out before time runs out.**

ZERO HOUR is a browser-based bomb-disposal game built for **CIS045-3 Distributed Service Architectures — Assignment 1**. Pilot a robot through a building, use its detector to locate hidden bombs, then solve puzzle panels to defuse them. Complete four sectors with changing weather to finish a campaign.

The project demonstrates a layered Express application, event-driven design, external API integrations, and account security. See [DESIGN.md](./DESIGN.md) for the architecture and design decisions.

## Features

- **Four-sector campaigns** with distinct maps, cities, and climate conditions.
- **Robot exploration** with WASD or arrow keys, a proximity detector, and contextual bomb discovery.
- **Three defuse modules:** wire cut, keypad, and cooling. A panel can require more than one module.
- **Dynamic weather effects:** rain reduces detector range, night reduces bomb visibility, wind slows the robot, cold increases battery penalties, and heat increases time penalties.
- **Player accounts and progression:** registration, login, campaign results, scores, and ranks.
- **API status log** for external service activity and failures.
- **Automated tests** using Node's built-in test runner, an in-memory database, and fake API clients.

## Requirements

- Node.js **20.6 or newer**
- npm
- An internet connection for live puzzle and weather data. The game continues with weather fallbacks if Open-Meteo is unavailable.

## Run locally

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create your local environment file:

   ```powershell
   # Windows PowerShell
   Copy-Item .env.example .env
   ```

   ```sh
   # macOS / Linux
   cp .env.example .env
   ```

3. Generate a session secret:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Put the generated value in `.env`:

   ```env
   SESSION_SECRET=paste-your-generated-value-here
   ```

   Keep `.env` private; it is excluded from Git.

4. Start the server:

   ```sh
   npm run dev
   ```

   For a regular start without automatic restarts, use `npm start`.

5. Open **http://localhost:3000**, register a codename and password, and start a campaign.

The SQLite database is created automatically at `data/zero-hour.sqlite` on first run. Local database files are excluded from Git.

## How to play

1. Register or log in, then start a campaign.
2. Move around each sector with **WASD** or the **arrow keys**. Follow the detector's signal to find hidden bombs.
3. Press **E** near a bomb to open its panel.
4. Solve the displayed module or modules before the panel timer expires.
5. Defuse every bomb to clear the sector. Battery carries forward with a recharge between sectors.
6. Clear all four sectors to complete the campaign. Running out of time or battery fails it.

Puzzle panels use values from the Fish Game API:

| Module | Puzzle |
| --- | --- |
| Wire cut | Choose the safe wire from the puzzle's fish count |
| Keypad | Enter the sum of the fish and chest counts |
| Cooling | Enter the chest count |

Incorrect answers and timeouts cost time and battery. Weather can make those penalties harsher and affect exploration.

## External services

| Service | Purpose | Credentials |
| --- | --- | --- |
| [Fish Game API](https://marcconrad.com/uob/fish/doc.php) | Supplies puzzle scans and values for defuse panels | None |
| [Open-Meteo](https://open-meteo.com/) | Supplies current weather for campaign cities | None |

The server validates API responses and applies request timeouts. Weather is cached, with safe fallback behavior when live data is unavailable. Puzzle answers remain server-side and are not sent to the browser.

## Tests

Run the full test suite:

```sh
npm test
```

Tests use Node's built-in test runner with fake API clients and an in-memory SQLite database. They do not call the external APIs or modify the local game database.

## Architecture

The server is organized by responsibility:

```text
Browser
  -> Express middleware
  -> routes (HTTP)
  -> services (game rules and orchestration)
  -> repositories (SQLite queries)
```

An in-process event bus decouples application events from listeners such as the terminal logger and API log. The browser uses vanilla JavaScript and canvas for game rendering.

| Path | Responsibility |
| --- | --- |
| `server.js` | Starts the HTTP server |
| `src/app.js` | Configures Express, sessions, middleware, routes, and listeners |
| `src/config.js` | Game, API, and security configuration |
| `src/routes/` | HTTP endpoints |
| `src/services/` | Authentication, puzzles, missions, campaigns, weather, and scoring |
| `src/repositories/` | SQLite persistence |
| `src/db/` | Database connection and schema |
| `src/events/`, `src/listeners/` | Event bus and event subscribers |
| `src/defuseModules/` | Wire, keypad, and cooling strategies |
| `src/levels/` | Maps, campaign order, cities, and bomb layouts |
| `public/` | Browser interface, styles, and game client |
| `tests/` | Automated tests |
| `docs/evidence/` | Assignment test evidence |

## Security notes

- Passwords are stored as bcrypt hashes.
- Sessions are server-side; the session cookie is `httpOnly` and `sameSite=lax`.
- Login failures are rate-limited and accounts are temporarily locked after repeated failures.
- Helmet adds security headers and a Content Security Policy.
- Puzzle answers are checked on the server and are not included in browser responses.
- Use a unique, randomly generated `SESSION_SECRET` in `.env`. Never publish that file.

This project is intended for local coursework and demonstration, not as a production deployment template. Sessions and rate-limit counters are in memory, the default local setup uses HTTP, and robot movement is client-side.

## Technology

- Node.js and Express
- SQLite with `better-sqlite3`
- Vanilla JavaScript, HTML, CSS, and canvas
- `bcryptjs`, `express-session`, `helmet`, and `express-rate-limit`

---

Created for **CIS045-3 Distributed Service Architectures — Assignment 1**.
