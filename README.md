# Cronoscalata

A 3D hill-climb time trial from Colle San Marco to San Giacomo in Ascoli Piceno, Italy. The 5.031 km course rises from 705 m to 1,085 m. Choose a vintage compact, a Gran Turismo or a single-seater. Each car has six combinations of daylight, darkness, dry roads, rain and snow.

Created by [Fabio Mariani](https://fabiomariani.github.io/).

**The editable game lives in `game/`.** The game, tests and build scripts run independently of any hosting service. The included source samples can regenerate the road and terrain offline. Read [Geography and licences](docs/GEOGRAPHY.md) before changing or redistributing those data.

## Start here

Use a modern browser with WebGL 2 and hardware acceleration. Install Node.js 20 or newer with npm for the development commands. Node 24 was used for release testing. Open a terminal in the extracted folder containing `package.json`.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) and choose **Start Race**. Refresh the browser after editing a source file. Stop the server with Ctrl+C. Set the environment variable `PORT` to change the port. The local server binds to loopback and serves only game assets.

The root package has zero external npm dependencies. Three.js, fonts and other browser resources are checked in, so `npm ci --offline` works without a populated package cache. Python and the optional verification package are only needed for their respective tools.

## Race and explore

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Accelerate | W or ↑ | Hold Gas |
| Brake | S, ↓ or Space | Hold Brake |
| Steer | A / D or ← / → | Hold the steering controls |
| Cycle camera | C | Camera button |
| Pause and resume | P or Esc | Pause, then Resume |
| Mute during a race | M | Speaker button |
| Explore a landmark | ← / → when the slider is unfocused | Previous, Next or the distance slider |

Hold the accelerator during the countdown. Brake before a tight turn and follow the roadside chevrons. Contact with the road edge costs speed. Each setup stores a personal best in browser storage when available.

Choose **3D course** (the map icon on small screens), then **Explore in 3D**. Drag horizontally to orbit, drag vertically or scroll to zoom, and use **Route** to show or hide the highlighted path. The marker follows the selected distance. The camera button cycles through drone, chase, bumper and elevated views. **Start race** always returns to San Marco.

**Ghost challenges** are asynchronous. Finish and choose **Copy challenge**. Send the link to someone who can access that same hosted game. The URL fragment carries a setup and split times. In the single-file edition, append the copied fragment to another local copy's address. The ghost represents pace along the centreline. There is no live multiplayer service, account backend or public leaderboard.

## Build and launch

```sh
npm run verify
npm start
```

The verification command runs the simulator and scene tests, produces both editions and checks all served assets using an ephemeral loopback port. To build without testing, run `npm run build`.

| Product | How to use it |
| --- | --- |
| `dist/` | Open the local server address after `npm start`, or publish the contents to GitHub Pages or another static host. Keep all subdirectories together. |
| `release/Cronoscalata.html` | Open this self-contained file directly in a modern browser with import map support. It also works without a connection. |

For GitHub Pages, publish the contents of `dist/` so that `index.html` and `.nojekyll` are at the root of the publishing source. See [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

The ordinary `game/index.html` and `dist/index.html` entry points use ES modules and binary fetches and need HTTP. For restricted local-file environments, use the HTTP edition. A host should serve JavaScript with a JavaScript MIME type and return the actual binary terrain at `data/montagna.bin`. No rewrite rules, API keys, build service or remote game assets are required.

## Make this your Git project

Extract the ZIP into a new directory. Its root contains the manifest, lockfile, ignore rules and source. If starting a new repository, run the following there.

```sh
git init -b main
git add .
git status --short
git commit -m "Import Cronoscalata"
```

Commit changes in `game/`, `tools/`, `scripts/`, `test/` and `docs/`. Both build products are disposable. The terrain and course files in `game/data/` are tracked on purpose so each commit can run immediately. Commit generator inputs and regenerated data together after a geography change. No repository history, host identity or credentials are included.

## Development guide

- [Architecture](docs/ARCHITECTURE.md) covers the state machine, units, simulation, renderer, assets and challenge protocol.
- [Geography and licences](docs/GEOGRAPHY.md) explains the measured anchors, reconstruction, data formats, input samples, regeneration steps and third-party notices.
- [Testing and limitations](docs/TESTING.md) explains regression tests, optional headless graphics checks, manual checks and priorities for further development.
- [Player-facing credits](game/credits.html) ship in both editions.

The application code, original models and artwork have no blanket open-source licence assigned. Third-party components and geographic datasets keep their own terms.
