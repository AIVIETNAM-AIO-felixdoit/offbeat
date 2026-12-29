// Accessibility and console check over every page state.
// AXE=<path to axe.min.js> node scripts/audit.mjs [base url]
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://localhost:4173'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
let bad = 0
const visit = async (size, hash, steps = []) => {
  const c = await b.newContext({ viewport: size, bypassCSP: true }), p = await c.newPage(), at = `${size.width} ${hash}`
  p.setDefaultTimeout(50000)
  p.on('console', (m) => m.type() === 'error' && (bad++, console.log(at, 'CONSOLE', m.text().slice(0, 200))))
  p.on('pageerror', (e) => (bad++, console.log(at, 'PAGEERROR', e.message)))
  await p.goto(`${base}/#${hash}`); await p.addScriptTag({ path: process.env.AXE }); await p.waitForTimeout(2500)
  for (const [name, act] of [['open', async () => {}], ...steps]) {
    await act(p); await p.waitForTimeout(600)
    const r = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }))
    console.log(at, name, 'violations', r.violations.length)
    for (const v of r.violations) { bad++; console.log('  ', v.impact, v.id, v.nodes.length, v.nodes[0].target.join(' '), '|', (v.nodes[0].failureSummary ?? '').split('\n')[1]?.trim().slice(0, 170)) }
  }
  await c.close()
}
const click = (name) => (p) => p.getByRole('button', { name, exact: true }).click()
const sizes = [{ width: 1440, height: 900 }, { width: 390, height: 844 }]
const lab = [['fixed', click('Fixed rate')], ['adaptive', click('Adaptive')], ['paused', click('Pause')], ['new network', click('New network')], ['tour', click('Play the tour')], ['tour stopped', click('Stop tour')]]
const duel = [['running', click('Start the round')], ['done', (p) => p.getByTestId('result').waitFor()]]
await Promise.all(sizes.flatMap((s) => [visit(s, 'lab', lab), visit(s, 'challenge', duel)]))
await Promise.all(sizes.flatMap((s) => [visit(s, 'rhythm', [['healthy', (p) => p.getByRole('slider').fill('0')]]), visit(s, 'evidence'), visit(s, 'science')]))
await b.close()
console.log(bad ? `${bad} problems` : 'clean')
process.exit(bad ? 1 : 0)
