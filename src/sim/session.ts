import { DT, Network } from './network.ts'
import { makeRng } from './rng.ts'
import { Cortex } from './run.ts'
import { AdaptiveController, CONTROLLER, Pulser } from './stimulators.ts'

export type Mode = 'off' | 'fixed' | 'adaptive'
export type Config = { pd: number; mode: Mode; hz: number; amp: number }
/** One cortical signal once its outcome is known. `errors[i]` counts mistakes by thalamic cell i. */
export type Outcome = { t: number; errors: number[] }
export type Frame = {
  t: number
  /** Flat pairs: global cell index (thalamus, STN, GPe, GPi blocks), time in ms. */
  spikes: number[]
  signals: number[]
  outcomes: Outcome[]
  /** Errors per signal over the recent window; null until enough signals were judged. */
  error: number | null
  hz: number
  gpeRate: number
  /** Charge per second relative to continuous 130 Hz at full amplitude. */
  chargeShare: number
}

export const FULL_CHARGE = 130 * 300 * 0.3
const WINDOW = 28
const MIN_SIGNALS = 6

/** A network that can be steered while it runs. Used by the live lab and the challenge. */
export class Session {
  readonly net: Network
  config: Config
  totalErrors = 0
  totalSignals = 0
  totalCharge = 0
  private readonly cortex: Cortex
  private readonly pulser = new Pulser()
  private controller = new AdaptiveController(CONTROLLER)
  private readonly hits: number[]
  private readonly late: number[]
  private open = -1
  private judgedFrom = 200
  private recent: number[] = []
  private gpeRate = 0
  private charge = 0
  private k = 0

  constructor(n: number, seed: number, config: Config) {
    const rng = makeRng(seed)
    this.config = config
    this.net = new Network(n, config.pd, rng)
    this.cortex = new Cortex(rng)
    this.hits = new Array(n).fill(0)
    this.late = new Array(n).fill(0)
  }

  get time() {
    return this.k * DT
  }

  configure(next: Partial<Config>) {
    if (next.mode === 'adaptive' && this.config.mode !== 'adaptive') this.controller = new AdaptiveController(CONTROLLER)
    this.config = { ...this.config, ...next }
    this.net.pd = this.config.pd
    this.recent = []
    this.judgedFrom = Math.max(this.judgedFrom, this.time + 100)
  }

  /** Move the disease level without restarting the measurement window. */
  drift(pd: number) {
    this.config.pd = pd
    this.net.pd = pd
  }

  advance(ms: number): Frame {
    const { net, cortex, hits, late } = this
    const n = net.n
    const spikes: number[] = []
    const signals: number[] = []
    const outcomes: Outcome[] = []
    const blocks = [net.fired.th, net.fired.stn, net.fired.gpe, net.fired.gpi]
    const steps = Math.round(ms / DT)
    let hz = 0
    for (let j = 0; j < steps; j++) {
      const t = this.k * DT
      const known = cortex.times.length
      const drive = cortex.at(t)
      if (cortex.times.length > known) {
        if (this.open >= 0) {
          const errors = hits.map((h, i) => (h === 1 ? 0 : 1) + late[i])
          outcomes.push({ t: this.open, errors })
          if (this.open >= this.judgedFrom) {
            const e = errors.reduce((a, b) => a + b, 0) / n
            this.recent.push(e)
            if (this.recent.length > WINDOW) this.recent.shift()
            this.totalErrors += e
            this.totalSignals++
          }
        }
        this.open = t
        signals.push(t)
        hits.fill(0)
        late.fill(0)
      }
      const { mode, amp } = this.config
      hz = mode === 'adaptive' ? this.controller.step(net) : mode === 'fixed' ? this.config.hz : 0
      const current = this.pulser.step(hz, amp)
      this.charge += (current - this.charge) * (DT / 400)
      this.totalCharge += current * DT
      net.step(drive, current)
      let gpe = 0
      for (let b = 0; b < 4; b++) {
        const f = blocks[b]
        for (let i = 0; i < n; i++) {
          if (!f[i]) continue
          spikes.push(b * n + i, t)
          if (b === 2) gpe++
          if (b === 0 && this.open >= 0) {
            if (t < this.open + 25) hits[i]++
            else late[i]++
          }
        }
      }
      this.gpeRate += ((gpe * 1000) / (n * DT) - this.gpeRate) * (DT / 300)
      this.k++
    }
    const r = this.recent
    return {
      t: this.time, spikes, signals, outcomes, hz,
      error: r.length >= MIN_SIGNALS ? r.reduce((a, b) => a + b, 0) / r.length : null,
      gpeRate: this.gpeRate,
      chargeShare: (this.charge * 1000) / FULL_CHARGE,
    }
  }
}
