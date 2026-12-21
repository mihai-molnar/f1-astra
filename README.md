# Astra

A top-down Three.js time trial with generated circuits and a shared SQLite leaderboard. Each six-character seed in the URL selects a circuit. Drivers can compete at different times.

## Play on GitHub Pages

[Open Astra](https://mihai-molnar.github.io/f1-astra/) or [try Santa Marina](https://mihai-molnar.github.io/f1-astra/?seed=ADR638).

Choose **Dry**, **Rain** or **Heavy rain** in the header before starting a lap. Changing weather keeps the layout. **New track** keeps the weather. Rain reduces acceleration and grip, lengthens braking distances and makes the car slide wider through turns. Brake early and ease off before turning. The braking guide adjusts to the conditions.

Select **Share track** and send the link to a friend. The link includes the weather. Everyone on the same circuit in the same conditions sees the same leaderboard and sector records. Links without a weather setting open the original dry track. A green **Live** indicator means the browser is connected. Each valid finish sends the driver's name and time to the other browsers on that track, even when it does not improve the standings. The board keeps each driver's fastest lap. Names and times are public to anyone with the seed.

**Sector timing** compares each split against all valid laps on the same circuit in the same weather. Purple marks a new track record, green a new personal best, and yellow a split that did not improve your best. A slower lap can still win a sector. The server verifies the controls up to each potential purple split in S1 and S2 and broadcasts a provisional notification. Only a verified finish saves sector records. Earlier lap totals remain on the leaderboard, but have no stored splits.

Legacy links containing `#lap=` still open the original browser-only replay challenge. Open the seed without the fragment to join the live board. Local records are not automatically published.

## Graphics

Open **?** to see the active renderer. Astra uses WebGPU when available, with WebGL 2 as a fallback. Both renderers use the same car geometry, track lighting and wet surface shaders. WebGPU adds HDR highlight compression and bloom. For WebGPU, open the game on localhost or over HTTPS. A plain HTTP link to a LAN address usually runs WebGL 2.

You can turn off lightning in **?**. The browser remembers this setting across circuits. Reduced motion also disables lightning.

## Live deployment

Cloudflare serves the API and a read-only WebSocket stream at `https://astra-live-board.f1-astra.workers.dev/api/board`. Each combination of circuit and weather uses a separate SQLite-backed Durable Object. The server verifies submitted controls and stores a per-track driver identifier, name, fastest lap and personal best for each sector. Driver tokens are sent in HTTPS headers and never broadcast.

- Pushes to `main` test and deploy the client to GitHub Pages. The public GitHub Actions variable `VITE_BOARD_URL` supplies the API URL. Omit it for a browser-only build. Never put credentials in this variable.
- Run `npx wrangler deploy` after Worker or shared simulation changes. The Worker uses the origin configured in `wrangler.jsonc`. Deploy the Worker before publishing a client that adds weather settings so the server can verify wet laps and keep records separate.
- Run `npm run test:pages` to test replay challenges. For local live testing, start `npx wrangler dev --local --port 8793 --var GAME_ORIGIN:http://127.0.0.1:4173` in one terminal and run `npm run test:live` in another. This uses two Chrome sessions and checks live delivery without a refresh.

## Run locally with the Node leaderboard

Use Node.js 24 or newer. From the project directory, run the following commands.

```sh
npm ci
npm run build
npm start
```

Open [localhost on port 5173](http://localhost:5173). Choose your name below the leaderboard. The dropdown under your name lets you pick one of 11 fictional team liveries inspired by the 2026 grid. All cars perform equally, and this browser remembers your choice across tracks. **New track** generates another circuit. Bookmark the current URL to come back to it.

**Share track** copies a link to the current circuit. When you visit localhost, the game suggests a private network address if available. Keep the server running and use the same local network. For friends on other networks, host the Node app on a public HTTPS origin with persistent storage. The production server serves both the game and its API. Hosting only the static files leaves the leaderboard unavailable.

| Control | Action |
| --- | --- |
| Enter | Start a flying lap |
| ↑ or W | Accelerate |
| ↓ or S | Brake |
| ← → or A D | Steer |
| R | Restart immediately |

Touch controls appear during the lap on touchscreens. Open **?** to toggle the braking guide. The arrows change from green to yellow to red as your speed approaches and exceeds the recommended speed for each section of track.

Trackside boards count down 200, 150, 100 and 50 metres to the start of a bend. Short approaches use only the distances that fit. Painted stripes on both verges line up with the signs, with the last 50 metres marked in yellow. Look for black chevrons at turn-in and orange bollards at the apex. These references stay visible when the driving guide is off. Scenery is consistent for everyone on a given seed.

The car accelerates automatically from 80 metres before the line. Timing starts at the crossing. Stay within track limits and complete three sectors in order. White lines are included. When all four tyre contact patches leave the track, the lap is deleted and timing stops. You have 1.8 seconds to steer and brake before the result appears. Gravel slows the car and leaves ruts. Distance boards break, bollards scatter and barriers stay fixed. A hard impact can tear off a wing or a wheel. Restart to reset the car and scenery. Each attempt has a five-minute limit.

In wet bends, excess speed, throttle, braking or a sudden lift can overload the rear tyres. Listen for tyre squeal. Steer against the rotation early and ease off the pedals to catch a slide. A spin itself does not invalidate your lap if you stay within the lines.

## Server and development

- `npm run dev` starts Vite and the API together. Rebuild before using `npm start` after source changes.
- `npm test` exercises the simulation and leaderboard, including 100 seeded laps.
- `npm run test:browser` builds and runs two simulated drivers through Chrome using Playwright. It requires an installed Google Chrome and uses a separate in-memory database. Append `-- --webgpu` to require WebGPU or `-- --webgl` to exercise the fallback.
- `PORT` overrides port 5173. `ASTRA_DB` overrides the default database path of `data/astra.sqlite`. Keep that file across deployments. Use a single Node process with the SQLite file on local disk.

The server replays the submitted control inputs at 120 Hz, checks track limits and computes the result. It retains each driver's fastest valid time for each seed and weather setting. The anonymous driver token is stored in browser local storage and is specific to the origin and browser profile. Clearing site data or switching browsers creates a new driver. Names are public on the leaderboard and can be changed. This is designed for friendly competition. Replay validation cannot distinguish automated controls from a human driver.
