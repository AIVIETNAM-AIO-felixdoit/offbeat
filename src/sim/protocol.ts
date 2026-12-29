import type { Config, Frame } from './session.ts'

export const LAB_CELLS = 40
export const DUEL_CELLS = 10
export const DUEL_MS = 8000

export type ToWorker =
  | { type: 'lab'; seed: number; config: Config }
  | { type: 'configure'; config: Partial<Config> }
  | { type: 'play'; playing: boolean }
  | { type: 'speed'; speed: number }
  | { type: 'duel'; seed: number }

export type Score = { error: number; charge: number }
export type FromWorker =
  | { type: 'frame'; frame: Frame; rival?: Frame; pd: number }
  | { type: 'finished'; you: Score; rival: Score }
