import { Engine } from './engine'

export const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`

let shared: Engine | null = null

/** The app-wide Stockfish engine, started on first use in its own Web Worker. Retries after a failed start. */
export function getEngine(): Engine {
  if (shared) return shared
  const worker = new Worker(ENGINE_URL)
  const engine = new Engine({
    send: (c) => worker.postMessage(c),
    onLine: (l) => worker.addEventListener('message', (e) => l(String(e.data))),
    onError: (l) => worker.addEventListener('error', (e) => l(new Error(e.message || 'The chess engine failed to load.'))),
    terminate: () => worker.terminate(),
  })
  engine.ready.catch(() => {
    worker.terminate()
    if (shared === engine) shared = null
  })
  shared = engine
  return engine
}
