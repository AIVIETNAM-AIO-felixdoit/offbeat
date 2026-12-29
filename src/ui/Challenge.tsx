import { useEffect, useRef, useState } from 'react'
import type { Frame } from '../sim/session.ts'
import { DUEL_CELLS, DUEL_MS, type FromWorker, type Score } from '../sim/protocol.ts'
import { Strip } from './strip.ts'
import { useSim } from './useSim.ts'

const SPEED = 0.25
const pct = (x: number) => `${Math.round(x * 100)}%`
const errs = (x: number) => (x * 100).toFixed(1)

function verdict(you: Score, rival: Score) {
  const cleaner = you.error < rival.error
  const lighter = you.charge < rival.charge
  if (cleaner && lighter) return 'You beat the controller on both counts'
  if (!cleaner && !lighter) return 'The controller was cleaner and used less charge'
  if (cleaner) return 'Fewer errors than the controller, but you paid for it in charge'
  return 'You used less charge, and more signals went wrong'
}

export function Challenge() {
  const mine = useRef<HTMLCanvasElement>(null)
  const theirs = useRef<HTMLCanvasElement>(null)
  const strips = useRef<Strip[]>([])
  const shown = useRef(0)
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready')
  const [hz, setHz] = useState(0)
  const [round, setRound] = useState(0)
  const [read, setRead] = useState<{ you: Frame; rival: Frame } | null>(null)
  const [result, setResult] = useState<{ you: Score; rival: Score } | null>(null)
  const send = useSim((m: FromWorker) => {
    if (m.type === 'finished') {
      setResult(m)
      setPhase('done')
      return
    }
    if (!m.rival) return
    strips.current[0]?.push(m.frame)
    strips.current[1]?.push(m.rival)
    if (performance.now() - shown.current > 150) {
      shown.current = performance.now()
      setRead({ you: m.frame, rival: m.rival })
    }
  })
  useEffect(() => {
    strips.current = [mine, theirs].map((c) => new Strip(c.current!, DUEL_CELLS, false, 1800))
  }, [])
  const start = () => {
    strips.current.forEach((s) => s.clear())
    setHz(0)
    setResult(null)
    setPhase('running')
    send({ type: 'speed', speed: SPEED })
    send({ type: 'duel', seed: 500 + Math.floor(Math.random() * 1e6) })
    setRound(round + 1)
  }
  const steer = (v: number) => {
    setHz(v)
    send({ type: 'configure', config: { hz: v } })
  }
  const left = Math.max(0, Math.ceil((DUEL_MS - (read?.you.t ?? 0)) / 1000 / SPEED))
  const row = (name: string, who: 'you' | 'rival', ref: React.RefObject<HTMLCanvasElement | null>) => (
    <div className="rounded-2xl bg-slide p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="text-xl font-bold">{name}</h2>
        <p className="tabular-nums text-haze">{Math.round(read?.[who].hz ?? 0)} pulses per second, GPe at {Math.round(read?.[who].gpeRate ?? 0)}</p>
      </div>
      <canvas ref={ref} className="h-[72px] w-full" role="img" aria-label={`${name}: which thalamic cells relayed each signal`} />
    </div>
  )
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pt-4 pb-14 sm:px-6">
      <div className="min-h-[9rem]">
        <h1 className="max-w-[24ch] text-[clamp(1.8rem,3.6vw,3rem)] font-bold" aria-live="polite">
          {phase === 'done' && result ? verdict(result.you, result.rival) : phase === 'running' ? `Keep the dots blue: ${left} seconds left` : 'Can you steer the stimulator better than the controller?'}
        </h1>
        <p className="prose-w mt-3 text-[17px] text-haze">
          The disease rises and fades during the round, the way symptoms do between doses of medication. You and the controller get identical networks and signals. Get the signals through, and spend as little charge as you can.
        </p>
      </div>
      {result && (
        <table className="w-full max-w-xl text-left text-[17px] tabular-nums" data-testid="result">
          <thead><tr className="border-b-2 border-ink"><th className="py-2">Round {round}</th><th>Errors per 100 signals</th><th>Charge used</th></tr></thead>
          <tbody>
            <tr className="border-b border-line"><td className="py-2 font-semibold">You</td><td>{errs(result.you.error)}</td><td>{pct(result.you.charge)}</td></tr>
            <tr className="border-b border-line"><td className="py-2 font-semibold">Controller</td><td>{errs(result.rival.error)}</td><td>{pct(result.rival.charge)}</td></tr>
          </tbody>
        </table>
      )}
      {phase === 'running' ? (
        <label className="block rounded-2xl bg-spark/25 p-5">
          <span className="flex justify-between text-lg font-bold"><span>Your pulse rate</span><span className="tabular-nums">{hz === 0 ? 'off' : `${hz} per second`}</span></span>
          <input autoFocus className="range" type="range" min={0} max={130} step={5} value={hz} onChange={(e) => steer(+e.target.value)} />
          <span className="text-[14px] text-haze">Drag, or use the arrow keys. A falling GPe number is the early warning.</span>
        </label>
      ) : (
        <button className="btn text-lg" onClick={start}>{phase === 'done' ? 'Play another round' : 'Start the round'}</button>
      )}
      {row('You', 'you', mine)}
      {row('Controller', 'rival', theirs)}
      <p className="text-[14px] text-haze">Charge is measured against stimulating at 130 pulses per second for the whole round. One round is {DUEL_MS / 1000} simulated seconds, played at quarter speed.</p>
    </div>
  )
}
