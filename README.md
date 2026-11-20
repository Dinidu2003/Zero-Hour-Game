# ZERO HOUR

CIS045-3 Distributed Service Architectures, Assignment 1
Author: D.U Galahitiyawa (2625078)

A web-based bomb-disposal game. You drive a robot through a building, find
hidden bombs with a detector, and defuse each one at a panel. Every panel
is a puzzle from the external **Fish Game API**
(https://marcconrad.com/uob/fish/doc.php), and the weather in each sector
comes from a second external API, **Open-Meteo** (https://open-meteo.com).

## Requirements
- Node.js 20.6 or newer
- npm
- Windows, macOS or Linux (the SQLite library downloads or compiles a binary on install)

## Setup
    npm install
    copy .env.example .env        (Windows)   |   cp .env.example .env   (macOS/Linux)
    # open .env and set SESSION_SECRET to a long random string
    npm run dev                   (auto-restart)   or   npm start

Open http://localhost:3000, click REGISTER, choose a codename and a
password (8-72 characters), and click START CAMPAIGN. The database file is
created automatically in `data/`. An internet connection is needed for the
two APIs; the game degrades safely if either is unavailable.

## Tests
    npm test

Uses Node's built-in test runner with an in-memory database and fake API
clients, so the tests never touch the network or real data.

## How the game works
- A **campaign** has 4 sectors in a fixed order, each with its own climate:
  clear skies, heavy rain, snowstorm and heat wave. Clear all four to win.
- Drive the robot with WASD or the arrow keys. The detector beeps faster and
  the signal bar fills as you approach a bomb. Press E at a bomb to open its
  panel. Bomb positions are random for every sector.
- Each panel shows a scan from the Fish API and one or more modules:
  - WIRE CUT: the fish count picks the safe wire (fish mod 3: 0 red, 1 blue, 2 green)
  - KEYPAD: enter fish + chests
  - COOLING: enter the number of chests
- A wrong answer or a panel timeout costs time and battery. The weather
  changes the cost: cold costs more battery, heat costs more time. Rain
  shortens the detector, night shrinks bomb visibility, wind slows the robot.
- The battery carries between sectors (+30 recharge). If the countdown or the
  battery runs out, the campaign fails and can be restarted.
- Accounts keep a rank, campaigns won and best score and rating.

## Project structure
    server.js                       starts the server
    src/app.js                      assembles Express (middleware, routes)
    src/config.js                   every tunable number
    src/db/database.js              opens SQLite, creates the tables
    src/events/eventBus.js          in-process event bus (EventEmitter)
    src/listeners/                  event subscribers (terminal log, API log)
    src/middleware/                 requireLogin, rate limiters
    src/routes/                     thin HTTP layer
    src/services/                   rules and logic (no HTTP, no SQL)
      FishApiClient.js              the only module that calls the Fish API
      WeatherClient.js              the only module that calls Open-Meteo
      WeatherService.js             10-minute cache and safe fallback
      WeatherRules.js               pure: weather and climate to game modifiers
      PuzzleService.js              puzzle storage, prefetch buffer, answer check
      MissionService.js             rules for one sector: countdown, battery, defusing
      CampaignService.js            rules for the 4-sector campaign
      MissionScore.js               pure: sector points and stars
      CampaignScore.js              pure: campaign rating
      AuthService.js                registration, login, account lockout
      ProfileService.js             rank and statistics
    src/defuseModules/              one file per defuse module (strategy pattern)
    src/levels/                     maps, campaign order, city pool, bomb layout
    src/repositories/               all SQL lives here
    public/                         front end (HTML, CSS, vanilla JS, canvas)
    scripts/showdb.js               prints the database tables for inspection
    tests/                          automated tests

## The four themes (see DESIGN.md for the full discussion)
1. Low coupling / high cohesion: layered modules; defuse modules as strategies.
2. Event-driven programming: server event bus plus browser event handlers.
3. Interoperability: two external HTTP/JSON APIs, each behind one client.
4. Virtual identity: bcrypt passwords, server-side sessions, httpOnly cookie,
   account lockout, rate limiting.

## Third-party packages
express, express-session, better-sqlite3, bcryptjs, helmet, express-rate-limit
(all from npm, listed in package.json).

## AI and external code disclosure
- Most of this project's code was written with Claude (Anthropic) assistance.
  I chose the game design and architecture, reviewed and tested each part,
  and can explain all of it. Files carry a comment saying so.
- The architecture pattern (layers, event bus, session handling) reuses ideas
  from an earlier project of mine, which the brief permits for code.
- The Fish Game API and its documentation belong to Marc Conrad, University of
  Bedfordshire. Open-Meteo is a free open weather API. Both are used as provided.
- No code was copied from other students.
