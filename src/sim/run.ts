import { DT, Network } from './network.ts'
import { gamma, makeRng, type Rng } from './rng.ts'

/** Sensorimotor pulses to thalamus: 14 Hz, gamma-distributed, cv 0.2, 3.5 uA/cm2 for 5 ms. */
export class Cortex {
  readonly times: number[] = []
  private next: number
  private until = -1
  private readonly rng: Rng
  constructor(rng: Rng) {
    this.rng = rng
    this.next = this.interval()
  }
  private interval() {
    return 1000 / gamma(this.rng, 25, 14 / 25)
  }
  /** Current at time t (ms). Records a pulse time when one starts. */
  at(t: number): number {
    if (t >= this.next) {
      this.times.push(t)
      this.until = t + 5
      this.next = t + this.interval()
    }
    return t < this.until ? 3.5 : 0
  }
}

/**
 * Error index of So et al. (2012): (missed + doubled + spurious thalamic responses) / pulses,
 * averaged over cells. Skips the first 200 ms and last 25 ms.
 */
export function errorIndex(pulses: number[], spikes: number[][], tmax: number, from = 200): number {
  const used = pulses.map((t, i) => ({ t, i })).filter((p) => p.t >= from && p.t <= tmax - 25)
  if (!used.length || !spikes.length) return 0
  let sum = 0
  for (const cell of spikes) {
    let errors = 0
    for (const { t, i } of used) {
      const end = Math.min(pulses[i + 1] ?? tmax, tmax)
      let hit = 0
      let late = 0
      for (const s of cell) {
        if (s < t || s >= end) continue
        if (s < t + 25) hit++
        else late++
      }
      if (hit !== 1) errors++
      errors += late
    }
    sum += errors / used.length
  }
  return sum / spikes.length
}

export type Trial = {
  pulses: number[]
  spikes: { th: number[][]; stn: number[][]; gpe: number[][]; gpi: number[][] }
  /** Sampled every 1 ms. */
  lfp: number[]
  gpi: number[]
  charge: number
  error: number
}

/** A stimulator returns the current for this step, given time and the latest network state. */
export type Stimulator = (t: number, net: Network) => number

export function runTrial(o: { n?: number; pd: number; seed: number; tmax: number; stim?: Stimulator; from?: number }): Trial {
  const n = o.n ?? 10
  const rng = makeRng(o.seed)
  const net = new Network(n, o.pd, rng)
  const cortex = new Cortex(rng)
  const mk = () => Array.from({ length: n }, () => [] as number[])
  const spikes = { th: mk(), stn: mk(), gpe: mk(), gpi: mk() }
  const lfp: number[] = []
  const gpi: number[] = []
  let charge = 0
  const steps = Math.round(o.tmax / DT)
  for (let k = 0; k < steps; k++) {
    const t = k * DT
    const I = o.stim ? o.stim(t, net) : 0
    charge += Math.abs(I) * DT
    net.step(cortex.at(t), I)
    for (const key of ['th', 'stn', 'gpe', 'gpi'] as const) {
      const f = net.fired[key]
      for (let i = 0; i < n; i++) if (f[i]) spikes[key][i].push(t)
    }
    if (k % 100 === 0) {
      lfp.push(net.lfp)
      gpi.push(net.gpiOutput())
    }
  }
  return { pulses: cortex.times, spikes, lfp, gpi, charge, error: errorIndex(cortex.times, spikes.th, o.tmax, o.from) }
}

/** Regular pulse train as in creatdbs.m: 300 uA/cm2, 0.3 ms. */
export function continuous(freq: number, amp = 300, width = 0.3): Stimulator {
  let next = 0
  let until = -1
  return (t) => {
    if (t >= next - 1e-9) {
      until = next + width
      next += 1000 / freq
    }
    return t < until - 1e-9 ? amp : 0
  }
}
