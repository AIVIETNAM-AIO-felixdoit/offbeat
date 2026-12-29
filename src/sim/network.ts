/**
 * Conductance-based basal ganglia-thalamus network.
 *
 * Port of the MATLAB model by So, Kent & Grill (2012), J Comput Neurosci 32:499-519,
 * ModelDB 141699, itself modified from Rubin & Terman (2004).
 * Equations, parameters, update order and the 0.01 ms Euler step follow the original.
 * Two deliberate differences: voltage-dependent gates are read from interpolated
 * tables for speed, and `n` (cells per nucleus) and `pd` (0 to 1) can take other values
 * than the original 10 and 0/1.
 */
import { gaussian, type Rng } from './rng.ts'

export const DT = 0.01 // ms

const V_MIN = -250
const V_MAX = 250
const RES = 20 // table entries per mV
const SIZE = (V_MAX - V_MIN) * RES + 2

const table = (f: (v: number) => number) => {
  const a = new Float64Array(SIZE)
  for (let i = 0; i < SIZE; i++) a[i] = f(V_MIN + i / RES)
  return a
}
const sig = (v: number, half: number, k: number) => 1 / (1 + Math.exp(-(v - half) / k))

// Thalamus
const thM3 = table((v) => sig(v, -37, 7) ** 3)
const thP2 = table((v) => sig(v, -60, 6.2) ** 2)
const thH = table((v) => sig(v, -41, -4))
const thR = table((v) => sig(v, -84, -4))
const thKh = table((v) => 0.128 * Math.exp(-(v + 46) / 18) + 4 / (1 + Math.exp(-(v + 23) / 5)))
const thKr = table((v) => 1 / (0.15 * (28 + Math.exp(-(v + 25) / 10.5))))
// STN (rates already include the phi factors)
const snM3 = table((v) => sig(v, -30, 15) ** 3)
const snA3 = table((v) => sig(v, -63, 7.8) ** 3)
const snN = table((v) => sig(v, -32, 8))
const snH = table((v) => sig(v, -39, -3.1))
const snR = table((v) => sig(v, -67, -2))
const snC = table((v) => sig(v, -20, 8))
const snKn = table((v) => 0.75 / (1 + 100 / (1 + Math.exp((v + 80) / 26))))
const snKh = table((v) => 0.75 / (1 + 500 / (1 + Math.exp((v + 57) / 3))))
const snKr = table((v) => 0.2 / (7.1 + 17.5 / (1 + Math.exp((v - 68) / 2.2))))
const snKc = table((v) => 0.08 / (1 + 10 / (1 + Math.exp((v + 80) / 26))))
// GPe and GPi share kinetics
const gpM3 = table((v) => sig(v, -37, 10) ** 3)
const gpA3 = table((v) => sig(v, -57, 2) ** 3)
const gpS2 = table((v) => sig(v, -35, 2) ** 2)
const gpN = table((v) => sig(v, -50, 14))
const gpH = table((v) => sig(v, -58, -12))
const gpR = table((v) => sig(v, -70, -2))
const gpK = table((v) => 1 / (0.05 + 0.27 / (1 + Math.exp((v + 40) / 12)))) // tau_n = tau_h
const synH = table((v) => sig(v, -57, 2))

const B_OFFSET = 1 / (1 + Math.exp(4))
const TAU_SYN = 5
const KICK_STN = 0.43 / (TAU_SYN * Math.exp(-1))
const KICK_GPI = 0.3 / (TAU_SYN * Math.exp(-1))

export class Network {
  readonly n: number
  pd: number
  /** Four voltage arrays, one entry per cell. */
  readonly vTh: Float64Array
  readonly vStn: Float64Array
  readonly vGpe: Float64Array
  readonly vGpi: Float64Array
  /** 1 for cells that crossed threshold upward during the last step. */
  readonly fired: { th: Uint8Array; stn: Uint8Array; gpe: Uint8Array; gpi: Uint8Array }
  /** Mean inhibitory synaptic current onto STN, used as a local field potential proxy. */
  lfp = 0

  private readonly g: Record<string, Float64Array>
  private readonly jitter: Float64Array

  /** `start` fixes initial voltages and GPe drive offsets; used by the reference test. */
  constructor(n: number, pd: number, rng: Rng, start?: { th: number[]; stn: number[]; gpe: number[]; gpi: number[]; jitter: number[] }) {
    this.n = n
    this.pd = pd
    const init = (given?: number[]) => (given ? Float64Array.from(given) : Float64Array.from({ length: n }, () => -62 + 5 * gaussian(rng)))
    this.vTh = init(start?.th)
    this.vStn = init(start?.stn)
    this.vGpe = init(start?.gpe)
    this.vGpi = init(start?.gpi)
    this.jitter = start ? Float64Array.from(start.jitter) : Float64Array.from({ length: n }, () => 2 * gaussian(rng))
    this.fired = { th: new Uint8Array(n), stn: new Uint8Array(n), gpe: new Uint8Array(n), gpi: new Uint8Array(n) }
    const at = (t: Float64Array, v: Float64Array) => Float64Array.from(v, (x) => {
        const y = (x - V_MIN) * RES, k = y | 0
        return t[k] + (y - k) * (t[k + 1] - t[k])
      })
    const zeros = () => new Float64Array(n)
    const ca = () => new Float64Array(n).fill(0.1)
    this.g = {
      h1: at(thH, this.vTh), r1: at(thR, this.vTh),
      n2: at(snN, this.vStn), h2: at(snH, this.vStn), r2: at(snR, this.vStn), c2: at(snC, this.vStn), ca2: ca(),
      n3: at(gpN, this.vGpe), h3: at(gpH, this.vGpe), r3: at(gpR, this.vGpe), ca3: ca(),
      n4: at(gpN, this.vGpi), h4: at(gpH, this.vGpi), r4: at(gpR, this.vGpi), ca4: ca(),
      s2: zeros(), z2: zeros(), s3: zeros(), s4: zeros(), z4: zeros(),
      s2o: zeros(), s3o: zeros(),
    }
  }

  /** Advance 0.01 ms. `cortex` drives thalamus, `dbs` is the current injected into STN. */
  step(cortex: number, dbs: number): void {
    const { n, pd, vTh, vStn, vGpe, vGpi, jitter, fired } = this
    const { h1, r1, n2, h2, r2, c2, ca2, n3, h3, r3, ca3, n4, h4, r4, ca4, s2, z2, s3, s4, z4, s2o, s3o } = this.g
    s2o.set(s2)
    s3o.set(s3)
    const appStn = 33 - 10 * pd + dbs
    const appGpe = 21 - 13 * pd
    const appGpi = 22 - 6 * pd
    let lfp = 0

    for (let i = 0; i < n; i++) {
      const prev = i === 0 ? n - 1 : i - 1
      const next = i === n - 1 ? 0 : i + 1
      const prev2 = i < 2 ? n - 2 + i : i - 2
      const sStn = s2o[i] + s2o[prev]
      const sGp = s3o[next] + s3o[prev2]

      // Thalamus
      {
        const v = vTh[i]
        const x = (v - V_MIN) * RES, k = x | 0, f = x - k
        const m3 = thM3[k] + f * (thM3[k + 1] - thM3[k])
        const p2 = thP2[k] + f * (thP2[k + 1] - thP2[k])
        const hi = thH[k] + f * (thH[k + 1] - thH[k])
        const ri = thR[k] + f * (thR[k + 1] - thR[k])
        const kh = thKh[k] + f * (thKh[k + 1] - thKh[k])
        const kr = thKr[k] + f * (thKr[k + 1] - thKr[k])
        const nk = 0.75 * (1 - h1[i])
        const nk2 = nk * nk
        const I = 0.05 * (v + 70) + 3 * m3 * h1[i] * (v - 50) + 5 * nk2 * nk2 * (v + 75) +
          5 * p2 * r1[i] * v + 1.4 * 0.08 * (v + 85) * s4[i]
        const w = v + DT * (cortex - I)
        h1[i] += DT * (hi - h1[i]) * kh
        r1[i] += DT * (ri - r1[i]) * kr
        fired.th[i] = v < -40 && w > -40 ? 1 : 0
        vTh[i] = w
      }

      // Subthalamic nucleus
      {
        const v = vStn[i]
        const x = (v - V_MIN) * RES, k = x | 0, f = x - k
        const m3 = snM3[k] + f * (snM3[k + 1] - snM3[k])
        const a3 = snA3[k] + f * (snA3[k + 1] - snA3[k])
        const b = 1 / (1 + Math.exp(-(r2[i] - 0.4) / 0.1)) - B_OFFSET
        const nn = n2[i] * n2[i]
        const It = 0.5 * a3 * b * b * (v - 140)
        const Ica = 2 * c2[i] * c2[i] * (v - 140)
        const Isyn = 0.5 * (v + 85) * (s3o[i] + s3o[next])
        lfp += Isyn
        const I = 2.25 * (v + 60) + 45 * nn * nn * (v + 80) + 37 * m3 * h2[i] * (v - 55) + It + Ica +
          20 * (v + 80) * (ca2[i] / (ca2[i] + 15)) + Isyn
        const w = v + DT * (appStn - I)
        n2[i] += DT * (snN[k] + f * (snN[k + 1] - snN[k]) - n2[i]) * (snKn[k] + f * (snKn[k + 1] - snKn[k]))
        h2[i] += DT * (snH[k] + f * (snH[k + 1] - snH[k]) - h2[i]) * (snKh[k] + f * (snKh[k + 1] - snKh[k]))
        r2[i] += DT * (snR[k] + f * (snR[k + 1] - snR[k]) - r2[i]) * (snKr[k] + f * (snKr[k + 1] - snKr[k]))
        ca2[i] += DT * 3.75e-5 * (-Ica - It - 22.5 * ca2[i])
        c2[i] += DT * (snC[k] + f * (snC[k + 1] - snC[k]) - c2[i]) * (snKc[k] + f * (snKc[k + 1] - snKc[k]))
        const spike = v < -10 && w > -10
        fired.stn[i] = spike ? 1 : 0
        const u = spike ? KICK_STN / DT : 0
        s2[i] += DT * z2[i]
        z2[i] += DT * (u - (2 / TAU_SYN) * z2[i] - s2[i] / (TAU_SYN * TAU_SYN))
        vStn[i] = w
      }

      // GPe, then GPi: same membrane, different drive
      for (let p = 0; p < 2; p++) {
        const V = p === 0 ? vGpe : vGpi
        const N = p === 0 ? n3 : n4, H = p === 0 ? h3 : h4, R = p === 0 ? r3 : r4, CA = p === 0 ? ca3 : ca4
        const v = V[i]
        const x = (v - V_MIN) * RES, k = x | 0, f = x - k
        const m3 = gpM3[k] + f * (gpM3[k + 1] - gpM3[k])
        const a3 = gpA3[k] + f * (gpA3[k + 1] - gpA3[k])
        const sq = gpS2[k] + f * (gpS2[k + 1] - gpS2[k])
        const kk = gpK[k] + f * (gpK[k + 1] - gpK[k])
        const nn = N[i] * N[i]
        const It = 0.5 * a3 * R[i] * (v - 120)
        const Ica = 0.15 * sq * (v - 120)
        const I = 0.1 * (v + 65) + 30 * nn * nn * (v + 80) + 120 * m3 * H[i] * (v - 55) + It + Ica +
          10 * (v + 80) * (CA[i] / (CA[i] + 10)) + 0.15 * v * sStn + 0.5 * (v + 85) * sGp
        const w = v + DT * ((p === 0 ? appGpe + jitter[i] : appGpi) - I)
        N[i] += DT * 0.1 * (gpN[k] + f * (gpN[k + 1] - gpN[k]) - N[i]) * kk
        H[i] += DT * 0.05 * (gpH[k] + f * (gpH[k + 1] - gpH[k]) - H[i]) * kk
        R[i] += DT * (gpR[k] + f * (gpR[k + 1] - gpR[k]) - R[i]) / 30
        CA[i] += DT * 1e-4 * (-Ica - It - 15 * CA[i])
        const spike = v < -10 && w > -10
        if (p === 0) {
          const y = (v - 20 - V_MIN) * RES, j = y | 0
          s3[i] += DT * (2 * (1 - s3[i]) * (synH[j] + (y - j) * (synH[j + 1] - synH[j])) - 0.04 * s3[i])
          fired.gpe[i] = spike ? 1 : 0
        } else {
          s4[i] += DT * z4[i]
          z4[i] += DT * ((spike ? KICK_GPI / DT : 0) - (2 / TAU_SYN) * z4[i] - s4[i] / (TAU_SYN * TAU_SYN))
          fired.gpi[i] = spike ? 1 : 0
        }
        V[i] = w
      }
    }
    this.lfp = lfp / n
  }

  /** Mean inhibition that GPi places on thalamus. */
  gpiOutput(): number {
    let s = 0
    for (let i = 0; i < this.n; i++) s += this.g.s4[i]
    return s / this.n
  }
}
