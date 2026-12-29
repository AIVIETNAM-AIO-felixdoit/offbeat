import { DUEL_CELLS, DUEL_MS, LAB_CELLS, type FromWorker, type Score, type ToWorker } from './protocol.ts'
import { FULL_CHARGE, Session } from './session.ts'

const post = (m: FromWorker) => self.postMessage(m)
let main: Session | null = null
let rival: Session | null = null
let playing = true
let speed = 0.5
let last = performance.now()

const score = (s: Session): Score => ({
  error: s.totalSignals ? s.totalErrors / s.totalSignals : 0,
  charge: s.totalCharge / (FULL_CHARGE * (DUEL_MS / 1000)),
})

self.onmessage = ({ data: m }: MessageEvent<ToWorker>) => {
  if (m.type === 'lab') {
    rival = null
    main = new Session(LAB_CELLS, m.seed, m.config)
  } else if (m.type === 'duel') {
    main = new Session(DUEL_CELLS, m.seed, { pd: 0, mode: 'fixed', hz: 0, amp: 300 })
    rival = new Session(DUEL_CELLS, m.seed, { pd: 0, mode: 'adaptive', hz: 0, amp: 300 })
  } else if (m.type === 'configure') {
    // In the challenge a new rate must not restart the scoring window.
    if (rival && main) Object.assign(main.config, m.config)
    else main?.configure(m.config)
  } else if (m.type === 'play') playing = m.playing
  else speed = m.speed
}

setInterval(() => {
  const now = performance.now()
  // A slow machine or a hidden tab slows the simulation down instead of building a backlog.
  const elapsed = Math.min(40, now - last)
  last = now
  if (!main || !playing) return
  const ms = elapsed * speed
  if (rival) {
    const pd = 0.5 - 0.5 * Math.cos((2 * Math.PI * main.time) / DUEL_MS)
    main.drift(pd)
    rival.drift(pd)
  }
  post({ type: 'frame', frame: main.advance(ms), rival: rival?.advance(ms), pd: main.config.pd })
  if (rival && main.time >= DUEL_MS) {
    post({ type: 'finished', you: score(main), rival: score(rival) })
    main = null
    rival = null
  }
}, 16)
