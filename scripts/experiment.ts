/**
 * npm run experiment
 * Simulated networks only. Controller settings were chosen on seeds 1-3 and frozen;
 * everything reported here uses seeds from 101 upward.
 */
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { rhythm } from '../src/sim/meanfield.ts'
import { runTrial } from '../src/sim/run.ts'
import { AdaptiveController, CONTROLLER, Pulser } from '../src/sim/stimulators.ts'

type Job = { set: 'episode' | 'sweep'; arm: string; hz: number; seed: number }
const EPISODE = 8000

if (!isMainThread) {
  parentPort!.on('message', (j: Job) => {
    const pulser = new Pulser()
    if (j.set === 'sweep') {
      const r = runTrial({ pd: j.arm === 'healthy' ? 0 : 1, seed: j.seed, tmax: 3000, stim: () => pulser.step(j.hz, 300) })
      parentPort!.postMessage({ ...j, error: r.error, charge: r.charge / 3 })
      return
    }
    const c = new AdaptiveController(CONTROLLER)
    const r = runTrial({
      pd: 0, seed: j.seed, tmax: EPISODE,
      stim: (t, net) => {
        net.pd = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / EPISODE)
        return pulser.step(j.arm === 'adaptive' ? c.step(net) : j.hz, 300)
      },
    })
    parentPort!.postMessage({ ...j, error: r.error, charge: (r.charge / EPISODE) * 1000 })
  })
} else {
  const pool = Math.max(1, Math.min(6, availableParallelism() - 2))
  const run = (jobs: Job[]) => new Promise<(Job & { error: number; charge: number })[]>((resolve, reject) => {
    const out: (Job & { error: number; charge: number })[] = []
    let next = 0
    for (let i = 0; i < pool; i++) {
      const w = new Worker(new URL(import.meta.url))
      const feed = () => (next < jobs.length ? w.postMessage(jobs[next++]) : w.terminate())
      w.on('message', (m) => { out.push(m); if (out.length === jobs.length) resolve(out); feed() })
      w.on('error', reject)
      feed()
    }
  })
  const summary = (rows: { error: number; charge: number }[]) => {
    const n = rows.length
    const mean = (k: 'error' | 'charge') => rows.reduce((a, r) => a + r[k], 0) / n
    const error = mean('error')
    const sd = Math.sqrt(rows.reduce((a, r) => a + (r.error - error) ** 2, 0) / (n - 1))
    return { n, error, ci95: (1.96 * sd) / Math.sqrt(n), charge: mean('charge') }
  }
  const seeds = (k: number) => Array.from({ length: k }, (_, i) => 101 + i)
  const t0 = performance.now()
  const first = await run([
    ...seeds(24).flatMap((seed) => [['off', 0], ['fixed130', 130], ['adaptive', 0]].map(([arm, hz]) => ({ set: 'episode', arm, hz, seed }) as Job)),
    ...seeds(12).flatMap((seed) => [0, 10, 20, 30, 40, 50, 60, 70, 90, 110, 130, 160].map((hz) => ({ set: 'sweep', arm: 'pd', hz, seed }) as Job)),
    ...seeds(12).map((seed) => ({ set: 'sweep', arm: 'healthy', hz: 0, seed }) as Job),
  ])
  const pick = (f: (r: (typeof first)[number]) => boolean) => summary(first.filter(f))
  const adaptive = pick((r) => r.arm === 'adaptive')
  // A fixed rate that spends the same charge as the controller: the fairest comparison.
  const matchedHz = Math.round(adaptive.charge / 90)
  const matched = summary(await run(seeds(24).map((seed) => ({ set: 'episode', arm: 'matched', hz: matchedHz, seed }))))
  const result = {
    controller: CONTROLLER,
    episode: { off: pick((r) => r.arm === 'off'), fixed130: pick((r) => r.arm === 'fixed130'), matched: { hz: matchedHz, ...matched }, adaptive },
    sweep: [...new Set(first.filter((r) => r.arm === 'pd').map((r) => r.hz))].sort((a, b) => a - b).map((hz) => ({ hz, ...pick((r) => r.arm === 'pd' && r.hz === hz) })),
    healthy: pick((r) => r.arm === 'healthy'),
    beta: Array.from({ length: 21 }, (_, i) => ({ disease: i / 20, ...rhythm(i / 20) })),
  }
  writeFileSync(new URL('../src/data/results.json', import.meta.url), JSON.stringify(result, null, 1))
  console.table(Object.entries(result.episode).map(([arm, r]) => ({ arm, networks: r.n, error: +r.error.toFixed(4), ci95: +r.ci95.toFixed(4), charge: Math.round(r.charge) })))
  console.table(result.sweep.map((r) => ({ hz: r.hz, error: +r.error.toFixed(3), ci95: +r.ci95.toFixed(3) })))
  console.log('healthy', result.healthy, 'matched Hz', matchedHz, ((performance.now() - t0) / 1000).toFixed(0) + ' s')
}
