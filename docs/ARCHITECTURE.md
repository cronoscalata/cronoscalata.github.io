# Architecture

## Project map

| Path | Responsibility |
| --- | --- |
| `game/index.html`, `game/styles/` | Page structure, garage, HUD, responsive controls and dialogs |
| `game/src/main.js` | Lifecycle, input events, timer, personal bests, challenge links, camera controls and course scrubbing |
| `game/src/rally.js` | Simulation, course sampling, signed curvature, braking prompts, collisions, timing and ghost codec |
| `game/src/render.js` | Three.js scene, camera transforms, lights, weather, route highlight, resolution and resource disposal |
| `game/src/mountain.js` | Terrain mesh, road ribbon, side roads, features, plants, houses, signs and barriers |
| `game/src/vehicles.js` | Three procedural car models, wheels, suspension cues, steering and lights |
| `game/src/scenery.js` | Deterministic random source, loading, surface textures, flags and gates |
| `game/src/resources.js` | Resource lookup for HTTP or embedded files |
| `game/src/audio.js` | Web Audio engine oscillators, wind, skids and countdown |
| `game/src/guide.js` | Scaled SVG course projection, separated labels and data credits |
| `game/data/`, `game/media/`, `game/vendor/` | Baked geography, visual assets, fonts, libraries and notices |
| `scripts/` | Development server, static build, portable edition and loopback checks |
| `test/` | Built-in Node regression suite |
| `tools/geography/`, `tools/verification/` | Optional offline data regeneration and headless rendering checks |

## Lifecycle and physics

The garage writes numeric car, weather and light selections. Starting either mode waits for the terrain, images and fonts. A race passes through loading, countdown, running and finish. Blur or a hidden document pauses driving and clears held inputs. Restart creates a new simulation. Leaving a run disposes geometry, material, texture and shadow resources. The WebGL renderer is shared between runs.

The frame clock limits the elapsed time taken from any single frame to 250 ms, then integrates increments of at most 1/120 s. A frame's last increment can be shorter. Forward distance `s` is measured in metres and velocity in m/s. Positive `x` in the simulation is to the driver's right. The world uses east-positive X, up-positive Y and south-positive Z. The sampling function `point(s, offset, lift)` converts between those spaces.

The car follows the road tangent. Longitudinal acceleration depends on class, current speed, grade, shoulder proximity and weather. Signed curvature times speed squared estimates lateral demand. Steering competes with the resulting outward drift. A speed-dependent steering response, damping and tyre grip determine lateral velocity. Road limits allow for half the car width. Contact clamps the offset, damps speed and briefly suppresses repeated impacts.

The driver receives advisory speeds, directions and braking cues. Timing uses interpolation at 25 m intervals and at the finish. The two displayed splits sample the timing history at 1,138 m and 3,088 m. The trip meter uses the calibrated race distance. See [Geography](GEOGRAPHY.md) for the small difference between chainage and accumulated mesh length.

## Rendering

Three.js r180 renders a perspective scene. The road strip and the terrain are separate meshes, with clearance along the asphalt to prevent overlapping surfaces. Procedural textures and seeded planting make repeats consistent. Near trees use three intersecting textured planes and more distant trees use two. The four species share a clipped texture atlas. Seeded shrubs and a small start-area planting supplement the mapped woodland.

Forests are grouped into roughly 155 m cells. Static roadside boxes use instancing in 210 m cells. Frustum and distance culling limit visible geometry. The shadow map is refreshed as its anchor moves along the course in clear daylight. Cars have a separate contact shadow. Night uses two spotlights, weather-specific headlight intensity and tone mapping. Rain and snow recycle particles around the camera. The raster size is capped and scales down after sustained slow frames.

Drone mode uses the selected station as its target. The highlighted ribbon is sampled from the 3D centreline every three metres. Its width varies with zoom. The overlay is drawn on top to retain visibility under trees. The marker is camera-facing. The explorer relaxes fog and omits precipitation to keep the route legible. These changes do not affect the race. The SVG guide uses the same alignment with south at the top and separate rows for landmark names.

## Storage and challenge compatibility

The local storage prefix is `summit-sp76:v1:`. The time key identifies car, night and weather in that order. Malformed or unsorted pace arrays are dropped. With blocked storage a best time lasts for the current page session.

The URL fragment `#sp76=` carries unpadded URL-safe Base64. Byte zero holds `car * 6 + night * 3 + weather`. Each subsequent three-byte big-endian value is a cumulative millisecond time. Distance zero is implicit. The last interval is six metres. Position is interpolated from time at the centreline. Challenge data is client-generated and untrusted.

## Making changes

1. **Handling** — change class parameters in `rally.js` and rerun the steered, unsteered and collision checks.
2. **Vehicles** — edit the body sections and materials in `vehicles.js`. For a new class, also update the garage, media, class table, key validation and challenge format.
3. **Course** — regenerate both data files together, then reconcile the turn windows, guide, split marks, stage names, collision zones and tests. Change both the storage prefix and link version for incompatible course changes.
4. **Distribution** — the HTTP build copies the editable game. The HTML build rewrites relative ES module imports into an import map, embeds fonts, images and terrain, and includes the notices. Use explicit relative imports with a `.js` suffix. Update `scripts/offline.mjs` when adding new module folders, dynamic imports or media types.

