// Automated loopback integration test of the production server and the built files.
import { gameServer } from './serve.mjs'
import { once } from 'node:events'
import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { extname } from 'node:path'
const server = gameServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const host = 'http://127.0.0.1:' + server.address().port
let count = 0
async function verify(dir) {
  const path = new URL('../game/' + dir, import.meta.url)
  for (const entry of await readdir(path, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      await verify(dir + entry.name + '/')
      continue
    }
    const file = dir + entry.name
    const response = await fetch(host + '/' + (file === 'index.html' ? '' : file))
    assert.equal(response.status, 200, file)
    if (extname(file) === '.js') assert.match(response.headers.get('content-type'), /javascript/)
    assert.deepEqual(
      Buffer.from(await response.arrayBuffer()),
      await readFile(new URL(entry.name, path)),
      file,
    )
    count++
  }
}
try {
  await verify('')
  assert.equal((await fetch(host + '/missing.js')).status, 404)
  assert.equal((await fetch(host + '/package.json')).status, 404)
  const offline = await readFile(new URL('../release/Cronoscalata.html', import.meta.url), 'utf8')
  assert.match(offline, /<title>Cronoscalata/)
  assert.ok(offline.includes('"@sp76/src/main.js"'))
  assert.ok(!/(?:src|href)="(?:\.\/)?(?:styles|media|src)\//.test(offline))
  console.log('Verified HTTP responses for all ' + count + ' deployed assets and the standalone build')
} finally {
  server.close()
  server.closeAllConnections()
}
