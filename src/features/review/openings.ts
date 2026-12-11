/**
 * Common openings by their usual move order. A game gets the name of the longest one its first moves match.
 * shortcut: about 50 common lines and move orders only (no transpositions); a full ECO table would cover the rest.
 */
const OPENINGS: [string, string][] = [
  ['e4', "King's Pawn Opening"],
  ['e4 e5', "King's Pawn Game"],
  ['e4 e5 Nf3', "King's Knight Opening"],
  ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez'],
  ['e4 e5 Nf3 Nc6 Bb5 a6', 'Ruy Lopez: Morphy Defense'],
  ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'Ruy Lopez: Berlin Defense'],
  ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
  ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'Italian Game: Giuoco Piano'],
  ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'Italian Game: Evans Gambit'],
  ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Italian Game: Two Knights Defense'],
  ['e4 e5 Nf3 Nc6 d4', 'Scotch Game'],
  ['e4 e5 Nf3 Nc6 Nc3', 'Three Knights Game'],
  ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Four Knights Game'],
  ['e4 e5 Nf3 Nf6', "Petrov's Defense"],
  ['e4 e5 Nf3 d6', 'Philidor Defense'],
  ['e4 e5 f4', "King's Gambit"],
  ['e4 e5 Nc3', 'Vienna Game'],
  ['e4 e5 Bc4', "Bishop's Opening"],
  ['e4 e5 Qh5', 'Wayward Queen Attack'],
  ['e4 c5', 'Sicilian Defense'],
  ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense: Najdorf Variation'],
  ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'Sicilian Defense: Dragon Variation'],
  ['e4 c5 Nc3', 'Sicilian Defense: Closed'],
  ['e4 c5 c3', 'Sicilian Defense: Alapin Variation'],
  ['e4 e6', 'French Defense'],
  ['e4 e6 d4 d5 e5', 'French Defense: Advance Variation'],
  ['e4 e6 d4 d5 exd5', 'French Defense: Exchange Variation'],
  ['e4 c6', 'Caro-Kann Defense'],
  ['e4 c6 d4 d5 e5', 'Caro-Kann Defense: Advance Variation'],
  ['e4 d5', 'Scandinavian Defense'],
  ['e4 Nf6', "Alekhine's Defense"],
  ['e4 d6', 'Pirc Defense'],
  ['e4 g6', 'Modern Defense'],
  ['d4', "Queen's Pawn Opening"],
  ['d4 d5', "Queen's Pawn Game"],
  ['d4 d5 c4', "Queen's Gambit"],
  ['d4 d5 c4 dxc4', "Queen's Gambit Accepted"],
  ['d4 d5 c4 e6', "Queen's Gambit Declined"],
  ['d4 d5 c4 c6', 'Slav Defense'],
  ['d4 d5 Bf4', 'London System'],
  ['d4 d5 Nf3 Nf6 Bf4', 'London System'],
  ['d4 Nf6', 'Indian Defense'],
  ['d4 Nf6 Bf4', 'London System'],
  ['d4 Nf6 c4 g6', "King's Indian Defense"],
  ['d4 Nf6 c4 g6 Nc3 d5', 'Grünfeld Defense'],
  ['d4 Nf6 c4 e6 Nc3 Bb4', 'Nimzo-Indian Defense'],
  ['d4 Nf6 c4 e6 Nf3 b6', "Queen's Indian Defense"],
  ['d4 Nf6 c4 c5', 'Benoni Defense'],
  ['d4 f5', 'Dutch Defense'],
  ['c4', 'English Opening'],
  ['Nf3', 'Zukertort Opening'],
  ['Nf3 d5 c4', 'Réti Opening'],
  ['f4', "Bird's Opening"],
  ['b3', 'Nimzo-Larsen Attack'],
  ['g3', "King's Fianchetto Opening"],
  ['f3', 'Barnes Opening'],
]

/** The opening a game began with, from its moves in SAN, or null if it's not one we know. */
export function identifyOpening(sans: string[]) {
  let best: { name: string; length: number } | null = null
  for (const [line, name] of OPENINGS) {
    const moves = line.split(' ')
    if (moves.length <= sans.length && moves.every((m, i) => m === sans[i]) && (!best || moves.length > best.length))
      best = { name, length: moves.length }
  }
  return best?.name ?? null
}
