// Uji "Formasi J-Sweep" di <iframe sandbox="allow-scripts"> dengan CSP mount /games asli:
// model .glb yang dibundel harus termuat tanpa permintaan jaringan, lalu tur dijalankan sampai
// tombol Selesai mengirim stage_complete('tour') + scenario_complete (mode CLIENT Gladhy).
// Tangkapan layar tiap bagian disimpan.
//   node scripts/sandbox-check-jsweep.mjs [outDir]
import http from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = process.argv[2] || path.join(root, 'dist/shots-jsweep')
mkdirSync(out, { recursive: true })
const buildHtml = readFileSync(path.join(root, 'dist/oprc-jsweep/index.html'))

// Persis CSP dari gladhy-backend/src/app.js (mount /games)
const GAME_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; " +
  "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors *"

const host = `<!doctype html><meta charset=utf-8><body style="margin:0;background:#000">
<iframe id=g src="/games/x/1/index.html" sandbox="allow-scripts" allow="fullscreen" style="width:100vw;height:100vh;border:0"></iframe>
<script>
window.msgs = []
const f = document.getElementById('g')
addEventListener('message', e => {
  if (e.source !== f.contentWindow) return
  window.msgs.push(e.data)   // mode CLIENT: induk tidak mengirim init
})
</script>`

const requests = []
const server = http.createServer((req, res) => {
  requests.push(req.url)
  if (req.url.startsWith('/games/')) {
    res.setHeader('Content-Security-Policy', GAME_CSP)
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.end(buildHtml)
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(host)
})
await new Promise((r) => server.listen(0, r))
const base = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1100, height: 680 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message))
page.on('requestfailed', (r) => errors.push('[requestfailed] ' + r.url()))

await page.goto(base)
const frame = page.frameLocator('#g')
const start = frame.locator('#btnStart')
await start.waitFor({ timeout: 30000 })
await frame.locator('#btnStart:not([disabled])').waitFor({ timeout: 60000 })
await page.screenshot({ path: path.join(out, '0-pembuka.png') })
await start.click()
for (let i = 0; i < 5; i++) {
  await page.waitForTimeout(3500)
  await page.screenshot({ path: path.join(out, `${i + 1}-bagian.png`) })
  await frame.locator('#btnNext').click()
}
await page.waitForTimeout(500)
const all = await page.evaluate(() => window.msgs)
const msgs = all.map((m) => m.type)
const stage = all.find((m) => m.type === 'stage_complete')
await browser.close(); server.close()

const ok = msgs.join(',') === 'scenario_ready,stage_complete,scenario_complete' &&
  stage.stage_key === 'tour' && stage.score === 100 && errors.length === 0 &&
  requests.every((u) => u === '/' || u.startsWith('/games/') || u === '/favicon.ico')
console.log(JSON.stringify({ ok, msgs, errors, requests }, null, 2))
process.exit(ok ? 0 : 1)
