import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { rhythm } from '../src/sim/meanfield.ts'
import { DT, Network } from '../src/sim/network.ts'
import { makeRng } from '../src/sim/rng.ts'
import { errorIndex, runTrial } from '../src/sim/run.ts'
import { Session } from '../src/sim/session.ts'
import { Pulser } from '../src/sim/stimulators.ts'

const refs = JSON.parse(readFileSync(new URL('./fixtures/reference.json', import.meta.url), 'utf8'))
for (const ref of refs) {
  test(`port matches the NumPy transcription (pd ${ref.pd}, DBS ${ref.dbs} Hz)`, () => {
    const net = new Network(10, ref.pd, makeRng(1), ref.start)
    const counts = [0, 0, 0]
    let worst = 0
    for (let i = 0; i < 15000; i++) {
      const t = (i * DT) % 70
      const dbs = ref.dbs && i % Math.round(1000 / ref.dbs / DT) < 30 ? 300 : 0
      net.step(t >= 20 && t < 25 ? 3.5 : 0, dbs)
      ;[net.fired.stn, net.fired.gpe, net.fired.gpi].forEach((f, j) => f.forEach((x) => (counts[j] += x)))
      if (i % 500 === 499 && i < 5000) {
        const row = ref.trace[(i - 499) / 500]
        ;[net.vTh, net.vStn, net.vGpe, net.vGpi].forEach((v, j) => (worst = Math.max(worst, Math.abs(v[0] - row[j]))))
      }
    }
    console.log('max voltage gap over 50 ms:', worst.toFixed(4), 'mV; spikes', counts, 'vs', ref.counts)
    assert.ok(worst < 1, `voltage gap ${worst} mV`)
    counts.forEach((c, j) => assert.ok(Math.abs(c - ref.counts[j]) <= Math.max(2, 0.03 * ref.counts[j])))
  })
}

test('error index counts misses, doubles and late spikes', () => {
  assert.equal(errorIndex([300, 400, 500], [[305, 405, 505]], 1000), 0)
  assert.equal(errorIndex([300, 400, 500, 600], [[305, 505, 510, 605, 650]], 1000), 3 / 4)
})

test('same seed gives the same trial', () => {
  const a = runTrial({ pd: 1, seed: 5, tmax: 300 }), b = runTrial({ pd: 1, seed: 5, tmax: 300 })
  assert.deepEqual(a.spikes, b.spikes)
})

test('pulser delivers the requested rate and charge', () => {
  const p = new Pulser()
  let charge = 0
  for (let i = 0; i < 100000; i++) charge += p.step(100, 300) * DT
  assert.ok(Math.abs(charge - 9000) < 100, `charge ${charge}`)
})

test('rate model is quiet when healthy and oscillates in beta when parkinsonian', () => {
  assert.equal(rhythm(0).hz, 0)
  const { hz } = rhythm(1)
  assert.ok(hz > 13 && hz < 30, `${hz} Hz`)
})

test('live session scores exactly like the published error index', () => {
  const live = new Session(10, 7, { pd: 1, mode: 'off', hz: 0, amp: 300 })
  for (let i = 0; i < 250; i++) live.advance(8)
  const trial = runTrial({ pd: 1, seed: 7, tmax: 2000 })
  const last = trial.pulses[trial.pulses.length - 1]
  const closed = errorIndex(trial.pulses.slice(0, -1), trial.spikes.th.map((c) => c.filter((s) => s < last)), last + 25)
  assert.ok(Math.abs(live.totalErrors / live.totalSignals - closed) < 1e-9)
})
