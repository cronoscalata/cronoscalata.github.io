import { resource } from './resources.js'
import { line } from '../data/course.js'
export function courseGuide() {
  // Project the same metre samples used by the race into a south-up strip map.
  const path = []
  for (let j = 60; j < 5092; j += 3) {
    const [x, y, z] = line[j]
    path.push([65 - 0.105 * x, 195 - 0.103 * z])
  }
  const route = path.map(([x, y]) => x.toFixed(2) + ',' + y.toFixed(2)).join(' ')
  const marks = [
    [0, 'San Marco'],
    [1138, 'Split 1'],
    [1550, 'Tornante 1'],
    [2060, 'Tornante 2'],
    [2580, 'Tornante 3'],
    [2770, 'Rifugio Paci'],
    [3088, 'Split 2'],
    [3347, 'Curva Cenni'],
    [4160, 'Ultimo tornante'],
    [5031, 'San Giacomo'],
  ]
  let labels = ''
  const rows = [364, 304, 271, 242, 215, 190, 166, 141, 88, 58]
  for (const [i, [s, name]] of marks.entries()) {
    const [east, , south] = line[s + 60]
    const x = 65 - 0.105 * east,
      y = 195 - 0.103 * south
    const row = rows[i]
    const main = s === 0 || s === 5031
    labels +=
      '<path stroke="#78868e" fill="none" d="M' +
      x +
      ' ' +
      y +
      'L110 ' +
      row +
      'H125"/><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      (main ? 5.5 : 3.2) +
      '" fill="' +
      (main ? '#ff5337' : '#ffc35c') +
      '" stroke="#152736" stroke-width="1"/><text x="135" y="' +
      (row + 5) +
      '" font-size="' +
      (main ? 18 : 15) +
      '">' +
      name +
      '</text><text x="302" y="' +
      (row + 5) +
      '" text-anchor="end" fill="#bbccd9">' +
      (s / 1000).toFixed(3) +
      '</text>'
  }
  return (
    '<p>Follow SP76 for 5.031 km from Colle San Marco to San Giacomo. The climb gains 380 m and includes four hairpins.</p>' +
    '<svg class="routeMap" viewBox="0 0 316 394" aria-label="Course map with distances in kilometres" role="img"><polyline points="' +
    route +
    '" stroke="#ff6944" stroke-width="3.2" fill="none"/><g fill="#fff5da" font-size="14" font-family="Barlow, sans-serif" stroke="none"><text x="302" y="24" text-anchor="end" fill="#bbccd9">KM</text>' +
    labels +
    '</g></svg>' +
    '<button data-action="explore" class="primary">Explore in 3D</button>' +
    '<details class="credits"><summary>Course data and accuracy</summary>' +
    '<p>The road follows the mapped SP76 centreline, aligned to the published start area and race length. The 10 m terrain grid is smoothed at the road and adjusted to the published start and finish elevations. Forest cover follows land-use data. Extra roadside plantings are illustrative. Individual trees, façades and road furniture are approximations.</p>' +
    '<p>Road and building data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. <a href="' +
    resource('data/course.js') +
    '" download="course.js">Derived course data</a> under <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a>.</p>' +
    '<p>Terrain adapted from Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023). <a href="https://doi.org/10.13127/tinitaly/1.1" target="_blank" rel="noopener">TINITALY, a digital elevation model of Italy with a 10 meters cell size</a> (version 1.1). INGV. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>' +
    '<p>Land cover adapted from © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>' +
    '<p>The alignment was checked against published route distances and <a target="_blank" rel="noopener" href="https://www.regione.marche.it/Regione-Utile/Ambiente/Cartografia-e-informazioni-territoriali/WMS">Regione Marche AGEA 2022 aerial photography</a>. Other landmark distances are approximate.</p><p><a href="' +
    resource('credits.html') +
    '" target="_blank" rel="noopener">Data and software credits</a></p></details>'
  )
}
