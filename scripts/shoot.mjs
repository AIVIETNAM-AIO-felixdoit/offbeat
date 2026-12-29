import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const base = process.argv[2] ?? 'http://localhost:4173'
const only = process.argv[3]?.split(',')
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const shoot = async (name, size, hash, act) => {
  if (only && !only.includes(name)) return
  const p = await b.newPage({ viewport: size })
  p.setDefaultTimeout(8000)
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(name, m.type(), m.text().slice(0, 300)))
  p.on('pageerror', (e) => console.log(name, 'PAGEERROR', e.message))
  await p.goto(`${base}/#${hash}`)
  await p.waitForTimeout(4000)
  const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => (performance.now() - t < 1500 ? (n++, requestAnimationFrame(f)) : r(Math.round(n / 1.5))); f() }))
  console.log(name, 'fps', fps)
  if (act) await act(p)
  await p.screenshot({ path: `shots/${name}.png`, fullPage: true })
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (wide > 0) console.log(name, 'overflows by', wide)
  await p.close()
}
const D = { width: 1440, height: 900 }, M = { width: 390, height: 844 }
{ const p = await b.newPage(); console.log(await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL) })); await p.close() }
await Promise.all([
  shoot('lab', D, 'lab'),
  shoot('lab-130', D, 'lab', async (p) => { await p.click('text=Fixed rate'); await p.waitForTimeout(5000) }),
  shoot('challenge', D, 'challenge', async (p) => { await p.click('text=Start the round'); await p.waitForTimeout(6000) }),
  shoot('rhythm', D, 'rhythm'),
])
await Promise.all([shoot('evidence', D, 'evidence'), shoot('science', D, 'science'), shoot('m-lab', M, 'lab'), shoot('m-evidence', M, 'evidence')])
await b.close()

