/**
 * STN-GP firing-rate model with transmission delays.
 * Nevado Holgado, Terry & Bogacz (2010), J Neurosci 30:12340-12352;
 * equations 1-4 and parameters as listed in Tables 1-2 of Pavlides, Hogan & Bogacz (2012),
 * Eur J Neurosci 36:2229-2239. `disease` interpolates linearly between the two published
 * weight sets; only the end points 0 and 1 are published states.
 */
const HEALTHY = { gs: 1.12, sg: 19.0, gg: 6.6, cs: 2.42, xg: 15.1 }
const PARKINSON = { gs: 10.7, sg: 20.0, gg: 12.3, cs: 9.2, xg: 139.4 }
const DELAY = 6, TAU_S = 6, TAU_G = 14, CTX = 27, STR = 2
const MS = 300, BS = 17, MG = 400, BG = 75
export const MF_DT = 0.1

const F = (x: number, M: number, B: number) => M / (1 + ((M - B) / B) * Math.exp((-4 * x) / M))

export function weights(disease: number) {
  const mix = (k: keyof typeof HEALTHY) => HEALTHY[k] + (PARKINSON[k] - HEALTHY[k]) * disease
  return { gs: mix('gs'), sg: mix('sg'), gg: mix('gg'), cs: mix('cs'), xg: mix('xg') }
}

export class MeanField {
  s = 20
  g = 60
  private readonly len = Math.round(DELAY / MF_DT)
  private readonly hs = new Float64Array(this.len).fill(20)
  private readonly hg = new Float64Array(this.len).fill(60)
  private k = 0
  step(disease: number): void {
    const w = weights(disease)
    const i = this.k % this.len
    const sd = this.hs[i], gd = this.hg[i]
    const ds = (F(w.cs * CTX - w.gs * gd, MS, BS) - this.s) / TAU_S
    const dg = (F(w.sg * sd - w.gg * gd - w.xg * STR, MG, BG) - this.g) / TAU_G
    this.hs[i] = this.s
    this.hg[i] = this.g
    this.s += MF_DT * ds
    this.g += MF_DT * dg
    this.k++
  }
}

/** Steady peak-to-trough STN swing (spk/s) and its frequency (Hz) after 1 s of settling. */
export function rhythm(disease: number): { swing: number; hz: number } {
  const m = new MeanField()
  for (let k = 0; k < 10000; k++) m.step(disease)
  const xs: number[] = []
  for (let k = 0; k < 10000; k++) { m.step(disease); xs.push(m.s) }
  const hi = Math.max(...xs), lo = Math.min(...xs), mid = (hi + lo) / 2
  if (hi - lo < 0.5) return { swing: hi - lo, hz: 0 }
  const up: number[] = []
  for (let i = 1; i < xs.length; i++) if (xs[i - 1] < mid && xs[i] >= mid) up.push(i * MF_DT)
  return { swing: hi - lo, hz: up.length > 1 ? (1000 * (up.length - 1)) / (up[up.length - 1] - up[0]) : 0 }
}
