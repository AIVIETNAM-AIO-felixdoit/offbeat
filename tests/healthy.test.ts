import assert from 'node:assert/strict'
import { test } from 'node:test'
import { continuous, runTrial } from '../src/sim/run.ts'

const mean = (pd: number, f = 0) =>
  [1, 2, 3].reduce((a, seed) => a + runTrial({ pd, seed, tmax: 1500, stim: f ? continuous(f) : undefined }).error, 0) / 3

test('healthy network relays cortex', () => {
  assert.ok(mean(0) < 0.08)
})
