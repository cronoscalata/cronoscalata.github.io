// Make a browser-ready HTML edition without a bundler or file:// module requests.
// Browser import maps keep each ES module a singleton, including the Three.js core.
import { readFile, mkdir, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Buffer } from 'node:buffer'
const mime = {
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript',
}
const data = (ext, bytes) => 'data:' + mime[ext] + ';base64,' + Buffer.from(bytes).toString('base64')
export async function makeOffline(root) {
  const read = (f) => readFile(path.join(root, 'game', f))
  const text = async (f) => (await read(f)).toString()
  const files = {},
    imports = {}
  const modules = ['data/course.js']
  for (const name of ['src', 'vendor/three']) {
    for (const entry of (await readdir(path.join(root, 'game', name))).sort()) {
      if (entry.endsWith('.js')) modules.push(name + '/' + entry)
    }
  }
  for (const name of modules) {
    const code = (await text(name)).replace(
      /(\bfrom\s*["'])(\.[^"']+\.js)(["'])/g,
      (_, prefix, rel, end) => {
        const key = path.posix.join(path.posix.dirname(name), rel)
        if (!modules.includes(key)) throw Error('Missing import ' + key)
        return prefix + '@sp76/' + key + end
      },
    )
    imports['@sp76/' + name] = data('.js', code)
  }
  const sources = [
    'icon.svg',
    'data/montagna.bin',
    ...(await readdir(path.join(root, 'game', 'media')))
      .sort()
      .filter((f) => !f.endsWith('.txt'))
      .map((f) => 'media/' + f),
  ]
  for (const f of sources) files[f] = data(path.extname(f), await read(f))
  let html = await text('index.html')
  for (const css of ['style', 'hud']) {
    const contents = (await text('styles/' + css + '.css')).replace(
      /\.\.\/media\/[\w.-]+/g,
      (p) => files[p.slice(3)],
    )
    html = html.replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => '<style>' + contents + '</style>')
  }
  html = html.replace(
    /(src|href)="(icon\.svg|media\/[\w.-]+)"/g,
    (_, attr, f) => attr + '="' + files[f] + '"',
  )
  let credits = await text('credits.html')
  for (const [_, license] of [...credits.matchAll(/href="([^"]+\.txt)"/g)]) {
    const id = path.basename(license, '.txt')
    const body = (await text(license)).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    credits = credits
      .replace('href="' + license + '"', 'href="#' + id + '"')
      .replace('</body>', () => '<pre id="' + id + '">' + body + '</pre></body>')
  }
  credits = credits.replace('href="data/course.js"', 'href="' + imports['@sp76/data/course.js'] + '"')
  const dynamic = Object.fromEntries(
    Object.entries(files).filter(([f]) => /\/(car|tree)\d\.webp$|\.bin$/.test(f)),
  )
  const bootstrap =
    '<script type="importmap">' +
    JSON.stringify({ imports }) +
    '</script>' +
    '<script>globalThis.sp76Files=' +
    JSON.stringify(dynamic) +
    ';' +
    'sp76Files["data/course.js"]=' +
    JSON.stringify(imports['@sp76/data/course.js']) +
    ';' +
    'sp76Files["credits.html"]=URL.createObjectURL(new Blob([' +
    JSON.stringify(credits).replaceAll('<', '\\u003c') +
    '],{type:"text/html;charset=utf-8"}));</script>' +
    '<script type="module">import "@sp76/src/main.js"</script>'
  html = html.replace(/<script\s+type="module"\s+src="src\/main\.js"\s*><\/script>/, () => bootstrap)
  if (!html.includes('type="importmap"') || html.includes('url(undefined)'))
    throw Error('Inline asset resolution failed')
  await mkdir(path.join(root, 'release'), { recursive: true })
  await writeFile(path.join(root, 'release', 'Cronoscalata.html'), html)
  console.log('Built standalone HTML in release/')
}
