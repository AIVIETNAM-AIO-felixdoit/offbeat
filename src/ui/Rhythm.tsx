import { useEffect, useRef, useState } from 'react'
import results from '../data/results.json'
import { MeanField, MF_DT } from '../sim/meanfield.ts'

const SPAN = 600 // ms shown
const S = '#b81b78'
const G = '#6a3fc8'

export function Rhythm() {
  const trace = useRef<HTMLCanvasElement>(null)
  const loop = useRef<HTMLCanvasElement>(null)
  const [disease, setDisease] = useState(1)
  const level = useRef(1)
  level.current = disease

  useEffect(() => {
    const m = new MeanField()
    const len = SPAN * 2
    const s = new Float32Array(len), g = new Float32Array(len)
    const tick = (ms: number) => {
      for (let k = 0; k < Math.round(ms / 0.5); k++) {
        for (let j = 0; j < 0.5 / MF_DT; j++) m.step(level.current)
        s.copyWithin(0, 1); g.copyWithin(0, 1)
        s[len - 1] = m.s; g[len - 1] = m.g
      }
    }
    tick(1200)
    const fit = (c: HTMLCanvasElement) => {
      const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
      const x = c.getContext('2d')!
      x.setTransform(dpr, 0, 0, dpr, 0, 0)
      x.clearRect(0, 0, w, h)
      x.lineJoin = 'round'
      x.font = '14px "Instrument Sans Variable", sans-serif'
      return { x, w, h }
    }
    let raf = 0
    let last = performance.now()
    const slow = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.03 : 0.12
    let owed = 0
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      owed += Math.min(50, now - last) * slow
      last = now
      const whole = Math.floor(owed * 2) / 2
      owed -= whole
      if (whole) tick(whole)
      if (!trace.current || !loop.current) return
      const TOP = 180
      {
        const { x, w, h } = fit(trace.current)
        const y = (v: number) => h - 24 - (v / TOP) * (h - 34)
        x.strokeStyle = '#c3c8e2'; x.fillStyle = '#5a5480'
        for (const v of [0, 50, 100, 150]) { x.beginPath(); x.moveTo(34, y(v)); x.lineTo(w, y(v)); x.stroke(); x.fillText(String(v), 2, y(v) + 4) }
        for (const [a, c] of [[g, G], [s, S]] as const) {
          x.strokeStyle = c; x.lineWidth = 3; x.beginPath()
          for (let i = 0; i < len; i++) x.lineTo(34 + (i / len) * (w - 40), y(a[i]))
          x.stroke(); x.lineWidth = 1
        }
      }
      {
        const { x, w, h } = fit(loop.current)
        const px = (v: number) => 34 + (v / 110) * (w - 46), py = (v: number) => h - 34 - (v / TOP) * (h - 46)
        x.strokeStyle = '#c3c8e2'; x.strokeRect(34, 12, w - 46, h - 46)
        x.fillStyle = S; x.fillText('STN rate', w / 2 - 20, h - 10)
        x.save(); x.translate(18, h / 2 + 20); x.rotate(-Math.PI / 2); x.fillStyle = G; x.fillText('Pallidum rate', -30, 0); x.restore()
        for (let i = len - 300; i < len - 1; i++) {
          x.strokeStyle = `rgba(28,20,64,${(i - len + 300) / 300})`; x.lineWidth = 2.5
          x.beginPath(); x.moveTo(px(s[i]), py(g[i])); x.lineTo(px(s[i + 1]), py(g[i + 1])); x.stroke()
        }
        x.fillStyle = '#f0a202'; x.beginPath(); x.arc(px(m.s), py(m.g), 7, 0, 7); x.fill(); x.lineWidth = 1
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  const here = results.beta[Math.round(disease * 20)]
  const W = 560, H = 200
  const cx = (d: number) => 40 + d * (W - 60), cy = (v: number) => H - 34 - (v / 75) * (H - 50)
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pt-4 pb-14 sm:px-6">
      <div>
        <h1 className="max-w-[24ch] text-[clamp(1.8rem,3.6vw,3rem)] font-bold">
          {here.hz ? `The circuit is stuck in a loop, ${here.hz.toFixed(0)} times a second` : 'The circuit settles and stays steady'}
        </h1>
        <p className="prose-w mt-3 text-[17px] text-haze">
          Recordings from people with Parkinson's show strong beta rhythms, roughly 13 to 30 cycles per second, in the STN. This second model shows one explanation. STN excites the pallidum, the pallidum shuts STN down 6 milliseconds later, and when those links are strong enough the delay turns balance into a rhythm.
        </p>
      </div>
      <label className="block max-w-xl">
        <span className="flex justify-between font-semibold"><span>Connection strengths</span><span className="tabular-nums text-haze">{Math.round(disease * 100)}% parkinsonian</span></span>
        <input className="range track-state" type="range" min={0} max={1} step={0.05} value={disease} onChange={(e) => setDisease(+e.target.value)} />
        <span className="flex justify-between text-[14px] text-haze"><span>Healthy weights</span><span>Parkinsonian weights</span></span>
      </label>
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <figure className="min-w-0 rounded-2xl bg-slide p-5">
          <figcaption className="mb-2 flex flex-wrap gap-x-5 font-semibold"><span>Spikes per second, last {SPAN} ms</span><span className="text-stn">STN</span><span className="text-gpe">Pallidum</span></figcaption>
          <canvas ref={trace} className="h-[280px] w-full" role="img" aria-label={here.hz ? `Both populations swing at ${here.hz.toFixed(1)} hertz` : 'Both populations are steady'} />
        </figure>
        <figure className="min-w-0 rounded-2xl bg-slide p-5">
          <figcaption className="mb-2 font-semibold">Each chasing the other</figcaption>
          <canvas ref={loop} className="h-[280px] w-full" role="img" aria-label="STN rate against pallidum rate" />
        </figure>
      </div>
      <figure className="max-w-2xl rounded-2xl bg-slide p-5">
        <figcaption className="mb-2 font-semibold">Size of the STN swing as connections strengthen (spikes per second)</figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="The swing is zero for healthy weights, starts between 10 and 20 percent, and reaches 68 spikes per second">
          {[0, 25, 50, 75].map((v) => <g key={v}><line x1={40} x2={W - 20} y1={cy(v)} y2={cy(v)} stroke="#c3c8e2" /><text x={32} y={cy(v) + 4} textAnchor="end" fontSize="13" fill="#5a5480">{v}</text></g>)}
          <text x={40} y={H - 10} fontSize="13" fill="#5a5480">Healthy weights</text><text x={W - 20} y={H - 10} fontSize="13" textAnchor="end" fill="#5a5480">Parkinsonian weights</text>
          <polyline fill="none" stroke={S} strokeWidth="3" points={results.beta.map((b) => `${cx(b.disease)},${cy(b.swing)}`).join(' ')} />
          <circle cx={cx(disease)} cy={cy(here.swing)} r="7" fill="#f0a202" stroke="#1c1440" strokeWidth="2" />
        </svg>
        <p className="mt-2 text-[14px] text-haze">Only the two ends are published states. Everything between them is a straight-line blend added for this page, so read the tipping point as a property of the model, not of patients.</p>
      </figure>
      <p className="prose-w text-[15px] text-haze">This model and the one in the lab are separate. The lab network does not produce a clear beta peak, so Offbeat does not claim that it does. Model: Nevado Holgado, Terry and Bogacz (2010), with parameters as listed by Pavlides, Hogan and Bogacz (2012).</p>
    </div>
  )
}
