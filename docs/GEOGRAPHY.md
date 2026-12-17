# Geographic data and credits

## What the simulation represents

The course uses the mapped SP76 between Colle San Marco and San Giacomo. The start anchor was projected onto the road near 42°49′46.9″ N, 13°34′46.6″ E. The finish is inferred along the alignment using the published 5,031 m distance. Approximate coordinates below describe the simulation.

| Station | Latitude | Longitude | Elevation in game |
| --- | --- | --- | --- |
| San Marco | 42.829739° N | 13.579600° E | 705 m |
| San Giacomo | 42.803589° N | 13.571020° E | 1,085 m |

| Evidence | How it was used | Limits |
| --- | --- | --- |
| Mapped SP76, nearby paths and buildings | Four main ways form the alignment. The renderer uses 35 subsidiary road segments and 118 building proxies. | Spline smoothing changes individual bend radii. Footprints are simplified to oriented boxes. |
| Published start area, distance, ascent, timing points and route diagram | Start and height anchors, 5.031 km chainage, 380 m climb, four hairpins and splits at 1.138 and 3.088 km | The exact finish paint, landmarks and warning boards are reconstructed. |
| Regional aerial imagery | Visual comparison of the centreline and main clearings | No photography is embedded or used as a surface texture. |
| 10 m terrain and land-cover grids | Slopes, woodland boundaries and the transition to open higher ground | Roadside heights are blended. Forest density, species, individual trees, grass and rock detail are procedural. |

The intended result is a geographically grounded driving course. There is no survey of individual lanes, cambers, guardrails, signs, façades or plants. The menu shows an illustrated Italian mountain scene. The three vehicle designs and handling parameters are fictional.

## Source inventory and attribution

- **OpenStreetMap** — © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [source extent](https://www.openstreetmap.org/#map=14/42.8150/13.5750) was requested as longitude 13.557 to 13.610 and latitude 42.785 to 42.833. The SP76 way IDs are 1212956050, 1263647590, 1212955374 and 760029263. `tools/geography/input/ways.json` retains relevant tags and coordinates. The edited line, turns, buildings and paths in `game/data/course.js` are supplied under ODbL 1.0. The game guide provides a copy of the derived database.
- **Elevation** — Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023). [TINITALY, a digital elevation model of Italy with a 10 meters cell size](https://doi.org/10.13127/tinitaly/1.1), version 1.1. INGV, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The two height archives contain selected pixels from tiles [w47085](https://tinitaly.pi.ingv.it/data_1.1/w47085_s10/w47085_s10.zip) and [w47585](https://tinitaly.pi.ingv.it/data_1.1/w47585_s10/w47585_s10.zip), resampled to local geometry. Each compressed NumPy file stores the raster shape, flat cell indices and original float32 values used for interpolation.
- **Land cover** — © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The included `worldcover.npz` holds a 6,000 × 6,000 class window of tile N42E012, starting at row 23,000 and column 16,000. It drives ground colours and tree eligibility.
- **Visual checks** — [Regione Marche mapping services](https://www.regione.marche.it/Regione-Utile/Ambiente/Cartografia-e-informazioni-territoriali/WMS), AGEA 2022 aerial imagery. Used for comparison only.

Retain the source notices, attribution links and modification notes with redistributed data. The game includes credits and a downloadable road database in the 3D guide.

## Reproduce the geography

The game runs from the included data. For geography development, use a separate Python 3.12 environment. The generator needs NumPy, SciPy, pyproj and Shapely. The pinned versions are listed in `tools/geography/requirements.txt`. From the project root on macOS or Linux, run these commands.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/geography/requirements.txt
.venv/bin/python tools/geography/generate.py
```

On Windows use `py -3.12 -m venv .venv` and replace `.venv/bin/python` with `.venv\Scripts\python.exe`. Package installation needs a package index or matching local wheels. Once installed, generation uses only bundled inputs. Allow roughly 1 GB of free memory.

The generator writes `tools/geography/output/course.js` and `tools/geography/output/montagna.bin`. It leaves the playable originals untouched. Compare the files before promoting them to `game/data/`. Rebuild and rerun the tests after a deliberate update. The original regeneration produced these SHA-256 digests.

| File | SHA-256 |
| --- | --- |
| course.js | `aa049f343b709d35c3c07d584699787b3ea7d3d9650b53846e76a0054f4f75d8` |
| montagna.bin | `c9d4fecc31235fd3a92028087c028637deaf5d4f7c8b35280deaa0c5af8bceef` |

Numerical libraries can order Delaunay triangles differently across versions. The packaged elevation samples cover the existing mesh. A new mesh or a changed road may require additional pixels. In that case install Pillow and extract the original tiles as `tools/geography/full/47085.tif` and `tools/geography/full/47585.tif`. The generator prefers these if present. For larger geographical changes also revisit the coordinate system, land-cover bounds, centreline way list, height anchors and turn windows.

## Processing and file formats

- Local origin is 13.575° E, 42.815° N. One degree of longitude maps to 81,787 m east and one degree of latitude to 111,086 m north. Terrain lookup transforms WGS84 positions to EPSG:32632. This local approximation is intended for this road corridor.
- A smoothed Hermite alignment is resampled at metre stations. Terrain heights are filtered with a 49-sample Gaussian, gradients constrained and endpoints anchored. The accumulated 3D polyline measures approximately 5,031.67 m. The timer uses exactly 5,031 m. Variable-density Delaunay sampling retains detail beside the road and coarsens the distant mountains.
- `course.js` contains `line` rows of east, elevation, south, heading and signed curvature. The first element is station −60 m, so station zero uses index 60. `rawTurns` holds entry, exit, signed degrees, peak curvature and a hairpin flag. Building rows carry X, Z, ground height, width, depth, yaw and name. Each path holds a track flag and X, Z, height samples.
- `montagna.bin` uses little-endian arrays. Three uint32 counts give vertices, triangles and trees. These are followed by XYZ int32 centimetres per vertex, uint16 land class and road distance in decimetres per vertex, three uint32 indices per triangle, then six int16 values per tree. A tree row stores X, Y, Z, height, species index and road distance. All tree measurements except the species index are decimetres.
- The release has 73,803 terrain vertices, 147,533 triangles and 39,787 seeded tree locations before small roadside additions. The position seed is 576. Scenery and surface noise use separate seeds in the rendering code.

## Software, models and artwork

Three.js 0.180.0 is bundled as two browser ES modules with its [MIT licence](../game/vendor/three/three-license.txt). Local Latin WOFF2 fonts came from Fontsource 5.3.1. [Anton](../game/media/anton-license.txt), [Barlow](../game/media/barlow-license.txt) and [Barlow Condensed](../game/media/barlow-condensed-license.txt) include their SIL Open Font License 1.1 notices.

The menu illustrations, car thumbnails and tree cutouts were generated for this game and prepared as local WebP assets. All 3D cars, road furniture and buildings are generated from editable code. Sound is synthesized. The original game code and art carry no additional open-source grant. The optional verification libraries and Python packages are separately installed tools with their own licences. Their binaries are excluded from the project archive.
