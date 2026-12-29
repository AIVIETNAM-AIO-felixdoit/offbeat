import { DT, type Network } from './network.ts'

export const PULSE_WIDTH = 0.3 // ms, as in So et al. (2012)

/** Pulse generator whose rate and amplitude may change while it runs. */
export class Pulser {
  private phase = 1
  private left = 0
  private readonly widthSteps = Math.round(PULSE_WIDTH / DT)
  step(freq: number, amp: number): number {
    if (freq <= 0) {
      this.phase = 1
      this.left = 0
      return 0
    }
    this.phase += (freq * DT) / 1000
    if (this.phase >= 1) {
      this.phase %= 1
      this.left = this.widthSteps
    }
    return this.left-- > 0 ? amp : 0
  }
}

export type ControllerConfig = { target: number; ki: number; maxHz: number; minHz: number; windowMs: number }

/**
 * Integral controller. It senses the mean GPe firing rate, which drops in the parkinsonian
 * state of this model, and moves stimulation frequency until the rate reaches the target.
 * This is a rule we designed for the model, not a clinical algorithm.
 */
export class AdaptiveController {
  freq = 0
  rate: number
  private want = 0
  private k = 0
  readonly cfg: ControllerConfig
  constructor(cfg: ControllerConfig) {
    this.cfg = cfg
    this.rate = cfg.target
  }
  step(net: Network): number {
    const { fired, n } = net
    let c = 0
    for (let i = 0; i < n; i++) c += fired.gpe[i]
    const a = DT / this.cfg.windowMs
    this.rate += a * ((c * 1000) / (n * DT) - this.rate)
    if (this.k++ % 1000 === 0) {
      this.want = Math.min(this.cfg.maxHz, Math.max(0, this.want + this.cfg.ki * (this.cfg.target - this.rate)))
      this.freq = this.want < this.cfg.minHz ? 0 : this.want
    }
    return this.freq
  }
}

/** Frozen after tuning on seeds 1-3. Do not retune on the evaluation seeds. */
export const CONTROLLER: ControllerConfig = { target: 60, ki: 0.15, maxHz: 130, minHz: 0, windowMs: 200 }
