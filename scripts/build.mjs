import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const { outputFiles } = await build({
  entryPoints: ['src/pet.js'],
  bundle: true,
  minify: true,
  write: false,
  outdir: 'dist',
  target: ['safari15', 'chrome100']
})
const script = outputFiles.find(file => file.path.endsWith('.js')).text
const css = outputFiles.find(file => file.path.endsWith('.css'))?.text ?? ''
const hash = createHash('sha256').update(script).digest('base64')
await mkdir('dist', { recursive: true })
await writeFile('dist/pet.html', `<!doctype html><html><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data: blob:">
<style>html,body{margin:0;overflow:hidden;background:transparent}${css}</style>
</head><body><script>${script}</script></body></html>`)
