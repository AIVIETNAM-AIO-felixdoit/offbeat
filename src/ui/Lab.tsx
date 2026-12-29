import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Config, Frame, Mode } from '../sim/session.ts'
import { LAB_CELLS, type FromWorker } from '../sim/protocol.ts'
import { Circuit, type LabelKey } from './circuit.ts'
import { Strip } from './strip.ts'
import { useSim } from './useSim.ts'

const START: Config = { pd: 1, mode: 'off', hz: 130, amp: 300 }
const LABELS: { key: LabelKey; name: string; role: string; color: string }[] = [
  { key: 'cortex', name: 'Cortex', role: 'sends movement signals', color: 'text-ink' },
  { key: 'th', name: 'Thalamus', role: 'must pass each one on', color: 'text-thal' },
  { key: 'stn', name: 'STN', role: 'excites the pallidum', color: 'text-stn' },
  { key: 'gpe', name: 'GPe', role: 'restrains STN and GPi', color: 'text-gpe' },
  { key: 'gpi', name: 'GPi', role: 'holds thalamus back', color: 'text-gpi' },
  { key: 'lead', name: 'Stimulating lead', role: 'pulses the STN', color: 'text-haze' },
]
const TOUR: { config: Partial<Config>; seconds: number; text: string }[] = [
  { config: { pd: 0, mode: 'off' }, seconds: 9, text: 'A healthy circuit. Each column of dots is one movement signal, and each blue dot is a thalamic cell that passed it on cleanly.' },
  { config: { pd: 1, mode: 'off' }, seconds: 10, text: 'Same circuit, parkinsonian settings. GPi fires about as often as before, but its timing falls apart, so thalamic cells miss signals or answer twice. Those are the red rings.' },
  { config: { pd: 1, mode: 'fixed', hz: 20, amp: 300 }, seconds: 9, text: 'Stimulate at 20 pulses per second. The lead is working, and almost nothing improves.' },
  { config: { pd: 1, mode: 'fixed', hz: 130, amp: 300 }, seconds: 9, text: 'Now 130 per second, a typical clinical rate. GPi fires even more than before, but evenly, and the signals come through. The stimulator never rests, though.' },
  { config: { pd: 0.6, mode: 'adaptive', amp: 300 }, seconds: 11, text: 'Milder symptoms, adaptive mode. The controller listens to GPe and uses only the pulses it needs. Watch the charge.' },
]

function describe(error: number | null) {
  if (error === null) return 'Counting signals…'
  const k = Math.round(error * 100)
  return k === 0 ? 'Every movement signal is getting through' : `${k} ${k === 1 ? 'error' : 'errors'} in every 100 movement signals`
}

function Field({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="flex justify-between gap-3 text-[15px]"><span className="font-semibold">{label}</span><span className="tabular-nums text-haze">{value}</span></span>
      {children}
    </label>
  )
}

export function Lab({ tourKey, onTourEnd }: { tourKey: number; onTourEnd: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<Partial<Record<LabelKey, HTMLElement | null>>>({})
  const circuit = useRef<Circuit | null>(null)
  const strip = useRef<Strip | null>(null)
  const shown = useRef(0)
  const [config, setConfig] = useState(START)
  const live = useRef(START)
  const [seed, setSeed] = useState(1)
  const [speed, setSpeed] = useState(0.25)
  const [playing, setPlaying] = useState(true)
  const [read, setRead] = useState<Frame | null>(null)
  const [noGl, setNoGl] = useState(false)
  const [step, setStep] = useState(-1)

  const send = useSim((m: FromWorker) => {
    if (m.type !== 'frame') return
    circuit.current?.spikes(m.frame.spikes, m.frame.signals.length > 0)
    circuit.current?.stimulate((m.frame.hz / 130) * (live.current.amp / 300))
    strip.current?.push(m.frame)
    const now = performance.now()
    if (now - shown.current > 200) {
      shown.current = now
      setRead(m.frame)
    }
  })

  useEffect(() => {
    strip.current = new Strip(canvas.current!, LAB_CELLS, true, 1600)
    try {
      circuit.current = new Circuit(host.current!, labels.current, LAB_CELLS)
    } catch {
      setNoGl(true)
    }
    return () => {
      circuit.current?.dispose()
      circuit.current = null
    }
  }, [])
  useEffect(() => {
    strip.current?.clear()
    send({ type: 'lab', seed, config: live.current })
  }, [seed, send])
  useEffect(() => send({ type: 'speed', speed }), [speed, send])
  useEffect(() => send({ type: 'play', playing }), [playing, send])

  const apply = (next: Partial<Config>) => {
    live.current = { ...live.current, ...next }
    setConfig(live.current)
    send({ type: 'configure', config: next })
  }
  const change = (next: Partial<Config>) => {
    setStep(-1)
    apply(next)
  }

  useEffect(() => {
    if (tourKey) {
      setPlaying(true)
      setSpeed(0.25)
      setStep(0)
    }
  }, [tourKey])
  useEffect(() => {
    if (step < 0) return
    apply(TOUR[step].config)
    const id = setTimeout(() => {
      if (step + 1 < TOUR.length) setStep(step + 1)
      else {
        setStep(-1)
        onTourEnd()
      }
    }, TOUR[step].seconds * 1000)
    return () => clearTimeout(id)
    // Each tour step applies once.
  }, [step])

  const error = read?.error ?? null
  const state = config.pd < 0.05 ? 'healthy' : config.pd > 0.95 ? 'parkinsonian' : `${Math.round(config.pd * 100)}% of the way`
  const modes: [Mode, string][] = [['off', 'Off'], ['fixed', 'Fixed rate'], ['adaptive', 'Adaptive']]

  return (
    <div className="mx-auto grid max-w-[1500px] gap-x-6 gap-y-4 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <section className="relative min-w-0" aria-label="Brain circuit">
        <div className="pointer-events-none z-10 min-h-[4.6rem] pt-2 lg:absolute">
          <h1 className="text-[clamp(1.8rem,3.6vw,3.1rem)] lg:max-w-[9.2ch] lg:text-[clamp(2.1rem,2.75vw,2.6rem)] font-bold" data-testid="verdict">{describe(error)}</h1>
        </div>
        <div ref={host} className="relative h-[380px] overflow-hidden sm:h-[500px] lg:h-[620px]" data-testid="stage">
          {LABELS.map((l) => (
            <div key={l.key} ref={(el) => { labels.current[l.key] = el }} className="pointer-events-none absolute top-0 left-0 text-center leading-tight">
              <span className={`block text-[15px] font-bold whitespace-nowrap ${l.color}`}>{l.name}</span>
              <span className="hidden text-[13px] whitespace-nowrap text-haze sm:block">{l.role}</span>
            </div>
          ))}
          {noGl && <p className="absolute inset-x-8 top-1/3 rounded-lg bg-slide p-4 text-center">The 3D view needs WebGL, which this browser has turned off. The simulation still runs, and the record below shows every spike.</p>}
        </div>
        {step >= 0 && (
          <div className="absolute inset-x-2 bottom-3 z-20 mx-auto flex max-w-2xl items-start gap-4 rounded-xl bg-ink p-4 text-slide sm:inset-x-6" role="status">
            <p className="flex-1 text-[17px] leading-snug">{TOUR[step].text}</p>
            <button className="shrink-0 font-semibold underline underline-offset-4" onClick={() => setStep(-1)}>Stop tour</button>
          </div>
        )}
      </section>

      <section className="space-y-5 self-start rounded-2xl bg-slide p-5 lg:mt-3" aria-label="Controls">
        <Field label="Circuit state" value={state}>
          <input className="range track-state" type="range" min={0} max={1} step={0.05} value={config.pd} aria-valuetext={state} onChange={(e) => change({ pd: +e.target.value })} />
          <span className="flex justify-between text-[13px] text-haze"><span>Healthy</span><span>Parkinsonian</span></span>
        </Field>
        <fieldset>
          <legend className="mb-2 text-[15px] font-semibold">Stimulation</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-glass p-1">
            {modes.map(([mode, name]) => (
              <button key={mode} aria-pressed={config.mode === mode} onClick={() => change({ mode })} className={`rounded-md px-1 py-2 text-[15px] font-semibold ${config.mode === mode ? 'bg-ink text-slide' : 'hover:bg-line/60'}`}>{name}</button>
            ))}
          </div>
        </fieldset>
        <Field label="Pulse rate" value={config.mode === 'off' ? 'off' : `${Math.round(config.mode === 'adaptive' ? read?.hz ?? 0 : config.hz)} per second`}>
          <input className="range" type="range" min={5} max={185} step={5} disabled={config.mode !== 'fixed'} value={config.mode === 'adaptive' ? read?.hz ?? 0 : config.hz} onChange={(e) => change({ hz: +e.target.value })} />
        </Field>
        <Field label="Pulse strength" value={`${Math.round(config.amp / 3)}%`}>
          <input className="range" type="range" min={30} max={300} step={30} disabled={config.mode === 'off'} value={config.amp} onChange={(e) => change({ amp: +e.target.value })} />
        </Field>
        <dl className="grid grid-cols-2 gap-4 border-t border-line pt-4">
          <div>
            <dt className="text-[14px] text-haze">Charge used</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">{Math.round((read?.chargeShare ?? 0) * 100)}%</dd>
            <dd className="text-[13px] text-haze">of nonstop 130 per second</dd>
          </div>
          <div>
            <dt className="text-[14px] text-haze">GPe activity</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">{Math.round(read?.gpeRate ?? 0)}</dd>
            <dd className="text-[13px] text-haze">spikes per second, per cell</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <button className="btn-quiet" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Resume'}</button>
          <button className="btn-quiet" onClick={() => setSeed(seed + 1)}>New network</button>
          <label className="ml-auto text-[14px] text-haze">Speed{' '}
            <select className="rounded-md border border-line bg-glass px-1 py-1.5 font-semibold text-ink" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
              <option value={0.05}>1/20</option><option value={0.1}>1/10</option><option value={0.25}>1/4</option><option value={0.5}>1/2</option>
            </select>
          </label>
        </div>
      </section>

      <section className="min-w-0 rounded-2xl bg-slide p-4 sm:p-5 lg:col-span-2" aria-label="Signal record">
        <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-haze">
          <span>Each column is one movement signal, and each dot one of 40 thalamic cells.</span>
          <span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-thal" />passed on cleanly</span>
          <span className="flex items-center gap-2"><i className="size-2.5 rounded-full border-2 border-lost" />missed, doubled or late</span>
        </div>
        <canvas ref={canvas} className="h-[280px] w-full" role="img" aria-label={`Recent signals and spikes. ${describe(error)}.`} />
      </section>
    </div>
  )
}
