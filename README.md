# Astra

A top-down Three.js time trial with generated circuits and a shared SQLite leaderboard. Each six-character seed in the URL selects a circuit. Drivers can compete at different times.

## Play on GitHub Pages

[Open Astra](https://mihai-molnar.github.io/f1-astra/) or [try Santa Marina](https://mihai-molnar.github.io/f1-astra/?seed=ADR638).

Select **Share track** to copy the circuit link. After you complete a valid lap the link includes your driver name and best replay. Your friend’s browser runs the replay to calculate the target time. They can drive a lap and send their own link back. Each link captures one lap at the time you shared it. Personal bests are stored in the browser. The Pages version has no central database.

Pushes to `main` run tests and build `dist-pages` with the project base path. GitHub Actions deploys that directory to Pages. Use `npm run test:pages` to check the static version in two Chrome sessions. The optional GitHub repository variable `VITE_BOARD_URL` switches the Pages build to a hosted compatible API. It must be a public HTTPS endpoint with CORS enabled for this site and support the `X-Driver` and `Content-Type` headers. Never include a secret in this variable.

## Run with a shared leaderboard

Use Node.js 24 or newer. From the project directory, run the following commands.

```sh
npm ci
npm run build
npm start
```

Open [localhost on port 5173](http://localhost:5173). Choose your name below the leaderboard. **New track** generates another circuit. Bookmark the current URL to come back to it.

**Share track** copies a link to the current circuit. When you visit localhost, the game suggests a private network address if available. Keep the server running and use the same local network. For friends on other networks, host the Node app on a public HTTPS origin with persistent storage. The production server serves both the game and its API. Hosting only the static files leaves the leaderboard unavailable.

| Control | Action |
| --- | --- |
| Enter | Start a flying lap |
| ↑ or W | Accelerate |
| ↓ or S | Brake |
| ← → or A D | Steer |
| R | Restart immediately |

Touch controls appear during the lap on touchscreens. Open **?** to toggle the braking guide. The arrows change from green to yellow to red as your speed approaches and exceeds the recommended speed for each section of track.

The car accelerates automatically from 80 metres before the line. Timing starts at the crossing. Stay within track limits and complete three sectors in order. White lines are included. A lap is deleted when all four tyre contact patches are outside. Each attempt has a five-minute limit.

## Server and development

- `npm run dev` starts Vite and the API together. Rebuild before using `npm start` after source changes.
- `npm test` exercises the simulation and leaderboard, including 100 seeded laps.
- `npm run test:browser` builds and runs two simulated drivers through Chrome using Playwright. It requires an installed Google Chrome and uses a separate in-memory database.
- `PORT` overrides port 5173. `ASTRA_DB` overrides the default database path of `data/astra.sqlite`. Keep that file across deployments. Use a single Node process with the SQLite file on local disk.

The server replays the submitted control inputs at 120 Hz, checks track limits and computes the result. It retains each driver's fastest valid time on each seed. The anonymous driver token is stored in browser local storage and is specific to the origin and browser profile. Clearing site data or switching browsers creates a new driver. Names are public on the leaderboard and can be changed. This is designed for friendly competition. Replay validation cannot distinguish automated controls from a human driver.
