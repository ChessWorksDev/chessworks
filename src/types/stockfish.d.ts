// The npm `stockfish` package (Node entry, used only in tests) ships no types.
declare module 'stockfish' {
  type NodeEngine = { processCommand(command: string): void; terminate(): void }
  const init: (flavor: string, onMessage: (line: string) => void) => NodeEngine
  export default init
}
