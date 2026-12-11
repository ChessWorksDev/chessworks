// Copies the Stockfish web-worker engine from node_modules into public/engine so Vite serves it.
// "lite single-threaded" is the only build that runs on GitHub Pages: the multi-threaded builds
// need COOP/COEP headers that Pages cannot send.
import { copyFileSync, mkdirSync } from 'node:fs'

const from = 'node_modules/stockfish'
const to = 'public/engine'
mkdirSync(to, { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync(`${from}/bin/${file}`, `${to}/${file}`)
// Stockfish is GPLv3: ship its license next to the binary.
copyFileSync(`${from}/Copying.txt`, `${to}/COPYING.txt`)
