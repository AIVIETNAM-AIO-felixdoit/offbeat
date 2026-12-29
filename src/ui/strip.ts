import type { Frame, Outcome } from '../sim/session.ts'

const COLORS = ['#1b5fd0', '#b81b78', '#6a3fc8', '#08756f']
const NAMES = ['Thalamus', 'STN', 'GPe', 'GPi']
const INK = '#1c1440'
const LOST = '#c93612'
const RING_BAND = 86

/** Scrolling record: dot columns show who relayed each signal, rasters show every spike. */
export class Strip {
  /** Rolling raster image: one pixel column per ms, written once per spike. */
  private readonly ring = document.createElement('canvas')
  private readonly ringCtx: CanvasRenderingContext2D
  private raf = 0
  private signals: number[] = []
  private outcomes: Outcome[] = []
  private t = 0
  private readonly canvas: HTMLCanvasElement
  private readonly n: number
  private readonly rasters: boolean
  private readonly span: number
  /** Milliseconds on screen: shorter on narrow screens so columns do not overlap. */
  private get view() {
    return this.canvas.clientWidth < 640 ? this.span * 0.33 : this.span
  }
  constructor(canvas: HTMLCanvasElement, n: number, rasters: boolean, span: number) {
    this.canvas = canvas
    this.n = n
    this.rasters = rasters
    this.span = span
    this.ring.width = span
    this.ring.height = 4 * RING_BAND
    this.ringCtx = this.ring.getContext('2d')!
  }

  clear() {
    this.t = 0
    this.ringCtx.clearRect(0, 0, this.ring.width, this.ring.height)
    this.signals = []
    this.outcomes = []
  }

  push(f: Frame) {
    if (this.rasters) {
      const c = this.ringCtx
      const col = (t: number) => Math.floor(t) % this.span
      for (let t = Math.floor(this.t) + 1; t <= Math.floor(f.t); t++) c.clearRect(col(t), 0, 1, this.ring.height)
      for (let i = 0; i < f.spikes.length; i += 2) {
        const cell = f.spikes[i]
        const b = Math.floor(cell / this.n)
        c.fillStyle = COLORS[b]
        c.fillRect(col(f.spikes[i + 1]), b * RING_BAND + 3 + Math.floor(((cell % this.n) / this.n) * (RING_BAND - 6)), 2, 2)
      }
    }
    this.t = f.t
    this.signals.push(...f.signals)
    this.outcomes.push(...f.outcomes)
    const from = f.t - this.span
    this.signals = this.signals.filter((s) => s >= from)
    this.outcomes = this.outcomes.filter((o) => o.t >= from)
    // Simulation frames can outpace the display; draw once per repaint.
    this.raf ||= requestAnimationFrame(() => {
      this.raf = 0
      this.draw()
    })
  }

  private draw() {
    const { canvas, n, t, view: span } = this
    const w = canvas.clientWidth, h = canvas.clientHeight
    const dpr = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    const g = canvas.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    const left = this.rasters ? 78 : 8
    const x = (time: number) => left + ((time - t + span) / span) * (w - left - 14)
    const cols = n > 10 ? 4 : 2
    const rows = n / cols
    const top = 14
    const dotsH = this.rasters ? 78 : h - 24
    const gap = Math.min(dotsH / rows, 9)
    const r = gap * 0.36
    g.font = '600 13px "Instrument Sans Variable", sans-serif'
    g.textBaseline = 'middle'
    if (this.rasters) {
      g.fillStyle = INK
      g.fillText('Signals', 0, top + dotsH / 2)
    }
    for (const s of this.signals) {
      const px = x(s)
      if (px < left) continue
      g.fillStyle = INK
      g.beginPath()
      g.moveTo(px - 4, 0)
      g.lineTo(px + 4, 0)
      g.lineTo(px, 7)
      g.fill()
      if (this.rasters) {
        g.fillStyle = 'rgba(28,20,64,.10)'
        g.fillRect(px - 0.5, top + dotsH, 1, h - top - dotsH)
      }
    }
    for (const o of this.outcomes) {
      const px = x(o.t)
      if (px < left) continue
      o.errors.forEach((e, i) => {
        const cx = px + ((i % cols) - (cols - 1) / 2) * gap
        const cy = top + 4 + Math.floor(i / cols) * gap
        g.beginPath()
        g.arc(cx, cy, e ? r * 0.85 : r, 0, 7)
        if (e) {
          g.strokeStyle = LOST
          g.lineWidth = 1.5
          g.stroke()
        } else {
          g.fillStyle = COLORS[0]
          g.fill()
        }
      })
    }
    if (!this.rasters) return
    const y0 = top + dotsH + 10
    const band = (h - y0) / 4
    NAMES.forEach((name, b) => {
      g.fillStyle = COLORS[b]
      g.fillText(name, 0, y0 + band * (b + 0.5))
    })
    const wide = w - left - 14
    const head = Math.floor(t) % this.span
    const recent = Math.min(head + 1, span)
    const older = span - recent
    if (older > 0) g.drawImage(this.ring, this.span - older, 0, older, this.ring.height, left, y0, (older / span) * wide, h - y0)
    g.drawImage(this.ring, head + 1 - recent, 0, recent, this.ring.height, left + (older / span) * wide, y0, (recent / span) * wide, h - y0)
  }
}
