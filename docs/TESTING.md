# Release checks and limitations

## Repeatable checks

From the repository root, `npm run verify` runs the following checks and builds both releases. It needs no external libraries or display.

| Test | What it exercises |
| --- | --- |
| `test/race.mjs` | Endpoint and mesh invariants, four hairpins, 18 assisted runs with zero hits, 18 unsteered comparisons, slower times with reduced grip and challenge round trips |
| `test/handling.mjs` | Both steering directions, braking to rest, increasing stopping distances, road-edge impacts, clean passes at the former barrier positions, randomized driving and a frozen finish clock |
| `test/scene.mjs` | Actual Three.js geometry and projection math with inert canvas calls. Four camera modes, two aspect ratios, multiple setups, route visibility, finite coordinates, steering, scene culling and 9,504 pose updates |
| `scripts/smoke.mjs` | Production HTTP handler on a temporary loopback port, HTTP status, JavaScript MIME type, byte comparison for all game files, missing paths and the standalone build |

## Optional graphics and interface suite

First run `npm run build` at the repository root. This additional suite uses Node.js 24, a separate package lock and native test dependencies. It can require Python, a C++ build toolchain and native build scripts for the graphics library. The main game and root checks are independent of this suite.

```sh
cd tools/verification
npm ci
npm test
```

The interface test uses LinkeDOM, simulated keyboard and click input, a synthetic clock and a renderer stub. It drives the course guide, label selection, route toggle, all cameras, setup, pause, restart, braking, finishing, local records and a ghost challenge. The graphics test uses the shipped renderer with ANGLE through node-gles-webgl2. A small adapter maps framebuffers and canvas uploads to the native graphics binding. It draws 16 sample frames, checks the graphics error state and pixel variation, and writes PNGs to the ignored `frames/` directory. Frame names contain car, night, weather, station and camera indices. The logs show geometry counts, draw calls and elapsed time including compilation and readback.

The graphics suite logs draw calls and triangle counts for the selected views. Frame rates depend on the target hardware. The interface and graphics tests run separately.

## Manual release checklist

1. Load both the static site and the single-file edition. Confirm the three garage illustrations, sound switch, help, route guide and record list.
2. Select each weather and lighting combination. Confirm precipitation, visibility, headlights, road grip and engine sound. Inspect the dry forest hairpin near 1.55 km and the exposed final approach.
3. Scrub to the start, splits and finish. Check that the locator centres on the selected station. Rotate, zoom, toggle the highlighted route and cycle all camera views.
4. Hold the throttle before the countdown ends. Steer through the bends and make controlled contact on each side to verify the speed loss.
5. Switch tabs during a run. Confirm pause and resume, restart, exit and correct clearing of held inputs. Repeat on touch hardware with the accelerator held while steering.
6. Finish, reload the page and race a personal ghost. Copy a challenge into a second browser with access to the game. Check full screen and resize in portrait and landscape.
7. For performance work, use the browser's frame timeline on target hardware. Profile cold and warm starts separately and check memory after repeated restarts.

## Known boundaries and next work

- The road uses a smoothed map centreline and calibrated heights. Road width, cambers, signs, building detail, tree placement and changing barriers are approximations. A surveyed line and bank angles would improve corner accuracy.
- This is a road-constrained driving model. Steering offsets the car relative to the tangent. Speed and lateral impacts are simulated without full rigid-body damage, free-roaming, reverse or four-wheel suspension physics.
- The ghost encodes pace only and can be altered by its sender. Competitive online rankings would need signed results and server-side validation.
- Weather modifies traction and visibility. Water flow, snow accumulation over time and tyre temperature are possible future systems.
- On devices with limited graphics memory, cold texture uploads and shader compilation can stall the first view. Additional levels of detail, asynchronously generated scenery and profiling on mobile hardware are useful priorities. Very slow frames are capped to protect stability, so game time can lag real time.
- Local personal bests depend on the browser origin and storage settings. Renaming a host or moving a local HTML file can separate stored records. Full screen, clipboard and audio availability depend on browser permissions.

