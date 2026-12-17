// The static site uses relative paths. The optional single-file edition supplies
// the same media as a lookup table and a self-contained credits page.
const embedded = globalThis.sp76Files
export const resource = (path) => embedded?.[path] ?? path
export function loadTerrain() {
  const url = embedded?.['data/montagna.bin'] ?? new URL('../data/montagna.bin', import.meta.url)
  return fetch(url).then((response) => {
    if (!response.ok) throw Error('Missing Montagna dei Fiori terrain')
    return response.arrayBuffer()
  })
}
