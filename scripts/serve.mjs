import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { extname, relative, resolve, isAbsolute } from 'node:path'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
}

export function gameServer(dev = false) {
  const root = fileURLToPath(new URL(dev ? '../game/' : '../dist/', import.meta.url))
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost/').pathname)
      const file = resolve(root, '.' + (path === '/' ? '/index.html' : path))
      const local = relative(root, file)
      const mime = types[extname(file)]
      if (isAbsolute(local) || local.startsWith('..') || !mime) throw Error('Unsupported path')
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime, 'Content-Length': data.length })
      res.end(req.method === 'HEAD' ? undefined : data)
    } catch {
      res.writeHead(404).end('File unavailable')
    }
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const dev = process.argv.includes('--dev')
  if (!dev)
    await readFile(new URL('../dist/index.html', import.meta.url)).catch(() => {
      console.error('Build the game first with npm run build.')
      process.exit(1)
    })
  const port = Number(process.env.PORT ?? 4173)
  const server = gameServer(dev)
  server.listen(port, '127.0.0.1', () =>
    console.log('Cronoscalata  http://127.0.0.1:' + server.address().port + '/'),
  )
}
