import { useCallback, useEffect, useRef } from 'react'
import type { FromWorker, ToWorker } from '../sim/protocol.ts'

/** Owns one simulation worker. Frames bypass React state so drawing stays smooth. */
export function useSim(onMessage: (m: FromWorker) => void) {
  const worker = useRef<Worker | null>(null)
  const handler = useRef(onMessage)
  handler.current = onMessage
  const send = useCallback((m: ToWorker) => worker.current?.postMessage(m), [])
  useEffect(() => {
    const w = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<FromWorker>) => handler.current(e.data)
    worker.current = w
    return () => {
      w.terminate()
      worker.current = null
    }
  }, [])
  return send
}
