/** npm run pattern: GPi firing rate and regularity in three conditions, 12 simulated networks each. */
import { writeFileSync } from 'node:fs'
import { continuous, runTrial } from '../src/sim/run.ts'

const measure = (name: string, pd: number, hz: number) => {
  const rates: number[] = [], cvs: number[] = []
  let example: number[][] = []
  for (let seed = 101; seed <= 112; seed++) {
    const t = runTrial({ pd, seed, tmax: 2300, stim: hz ? continuous(hz) : undefined })
    const cells = t.spikes.gpi.map((c) => c.filter((s) => s >= 300))
    let cv = 0
    for (const s of cells) {
      const d = s.slice(1).map((x, i) => x - s[i])
      const m = d.reduce((a, b) => a + b, 0) / d.length
      cv += Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length) / m / cells.length
    }
    rates.push(cells.flat().length / cells.length / 2)
    cvs.push(cv)
    if (seed === 101) example = cells.slice(0, 5).map((c) => c.filter((s) => s < 900).map((s) => +(s - 300).toFixed(1)))
  }
  const stat = (x: number[]) => {
    const mean = x.reduce((a, b) => a + b, 0) / x.length
    return { mean, ci95: (1.96 * Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (x.length - 1))) / Math.sqrt(x.length) }
  }
  return { name, rate: stat(rates), cv: stat(cvs), example }
}
const out = [measure('Healthy', 0, 0), measure('Parkinsonian', 1, 0), measure('Parkinsonian, 130 per second', 1, 130)]
writeFileSync(new URL('../src/data/pattern.json', import.meta.url), JSON.stringify(out))
console.table(out.map((o) => ({ name: o.name, rate: o.rate.mean.toFixed(1), rateCI: o.rate.ci95.toFixed(1), cv: o.cv.mean.toFixed(2), cvCI: o.cv.ci95.toFixed(2) })))
