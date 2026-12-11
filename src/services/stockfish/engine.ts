// UCI client for Stockfish. The engine itself runs in a Web Worker (browser) or in-process (Node tests);
// both are reached through a Transport, so the main thread never blocks on a search.

export type Transport = {
  send(command: string): void
  onLine(listener: (line: string) => void): void
  onError(listener: (error: unknown) => void): void
  terminate(): void
}

/** One principal variation. `score` is in centipawns from the side to move's view; mates map near ±MATE_SCORE. */
export type PvLine = { multipv: number; depth: number; score: number; mate: number | null; pv: string[] }
export type SearchResult = { bestMove: string | null; lines: PvLine[] }
export type SearchLimits = { depth?: number; movetimeMs?: number }

export const MATE_SCORE = 100_000
const STARTUP_TIMEOUT_MS = 20_000

/** Parses an `info ... score ... pv ...` line. Ignores bound-only scores and lines without a PV. */
export function parseInfo(line: string): PvLine | null {
  if (!line.startsWith('info ')) return null
  const t = line.split(' ')
  const at = (key: string) => t.indexOf(key)
  const scoreAt = at('score')
  const pvAt = at('pv')
  if (scoreAt < 0 || pvAt < 0 || t[scoreAt + 3] === 'lowerbound' || t[scoreAt + 3] === 'upperbound') return null
  const kind = t[scoreAt + 1]
  const value = Number(t[scoreAt + 2])
  const mate = kind === 'mate' ? value : null
  const score = mate === null ? value : Math.sign(mate || -1) * (MATE_SCORE - Math.abs(mate))
  return {
    multipv: at('multipv') >= 0 ? Number(t[at('multipv') + 1]) : 1,
    depth: Number(t[at('depth') + 1]),
    score,
    mate,
    pv: t.slice(pvAt + 1),
  }
}

export class Engine {
  /** Resolves once the engine has answered `uciok` and `readyok`. */
  readonly ready: Promise<void>
  private transport: Transport
  private listeners = new Set<(line: string) => void>()
  private queue: Promise<unknown> = Promise.resolve()
  private failure: unknown = null
  private failListeners = new Set<(e: unknown) => void>()

  constructor(transport: Transport) {
    this.transport = transport
    transport.onLine((line) => this.listeners.forEach((l) => l(line)))
    transport.onError((e) => this.fail(e ?? new Error('Engine error')))
    this.ready = this.enqueue(async () => {
      const timeout = setTimeout(() => this.fail(new Error('The chess engine did not start.')), STARTUP_TIMEOUT_MS)
      try {
        await this.request('uci', (l) => l === 'uciok')
        await this.request('isready', (l) => l === 'readyok')
      } finally {
        clearTimeout(timeout)
      }
    })
  }

  /** Searches `fen`. Options (e.g. Skill Level, MultiPV) are set first, since the engine is shared. */
  search(fen: string, limits: SearchLimits, options: Record<string, string | number> = {}): Promise<SearchResult> {
    return this.enqueue(async () => {
      for (const [name, value] of Object.entries(options)) this.transport.send(`setoption name ${name} value ${value}`)
      await this.request('isready', (l) => l === 'readyok')
      this.transport.send(`position fen ${fen}`)
      const lines = new Map<number, PvLine>()
      const go = ['go']
      if (limits.depth) go.push('depth', String(limits.depth))
      if (limits.movetimeMs) go.push('movetime', String(Math.max(1, Math.round(limits.movetimeMs))))
      const best = await this.request(go.join(' '), (l) => l.startsWith('bestmove'), (l) => {
        const info = parseInfo(l)
        if (info) lines.set(info.multipv, info)
      })
      const move = best.split(' ')[1]
      return { bestMove: move && move !== '(none)' ? move : null, lines: [...lines.values()].sort((a, b) => a.multipv - b.multipv) }
    })
  }

  /** Tells the engine a new game starts (clears its hash). */
  newGame() {
    return this.enqueue(async () => {
      this.transport.send('ucinewgame')
      await this.request('isready', (l) => l === 'readyok')
    })
  }

  /** Ends the current search early; it still resolves with the best move so far. */
  stop() {
    this.transport.send('stop')
  }

  terminate() {
    this.fail(new Error('Engine terminated'))
    this.transport.terminate()
  }

  private fail(e: unknown) {
    this.failure = e
    this.failListeners.forEach((l) => l(e))
  }

  // Runs tasks one at a time so concurrent callers never interleave UCI commands.
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task)
    this.queue = run.catch(() => undefined)
    return run
  }

  /** Sends a command and resolves with the first line matching `done`, passing other lines to `each`. */
  private request(command: string, done: (line: string) => boolean, each?: (line: string) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.failure) return reject(this.failure)
      const cleanup = () => {
        this.listeners.delete(onLine)
        this.failListeners.delete(onFail)
      }
      const onLine = (line: string) => {
        if (done(line)) {
          cleanup()
          resolve(line)
        } else each?.(line)
      }
      const onFail = (e: unknown) => {
        cleanup()
        reject(e)
      }
      this.listeners.add(onLine)
      this.failListeners.add(onFail)
      this.transport.send(command)
    })
  }
}
