import { cp, rm, readFile, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { makeOffline } from './offline.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
const game = join(root, 'game'),
  dist = join(root, 'dist')
for (const part of [
  'index.html',
  'src/main.js',
  'vendor/three/three.module.min.js',
  'data/course.js',
  'data/montagna.bin',
  'credits.html',
]) {
  const file = await stat(join(game, part))
  if (!file.size) throw Error('Missing asset ' + part)
}
const html = await readFile(join(game, 'index.html'), 'utf8')
if (!html.includes('<title>Cronoscalata')) throw Error('Expected game title')
await rm(dist, { recursive: true, force: true })
await cp(game, dist, { recursive: true })
await writeFile(join(dist, '.nojekyll'), '')
console.log('Built static game in dist/')
await makeOffline(root)
