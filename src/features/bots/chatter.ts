import type { Color, Move, PieceSymbol } from 'chess.js'
import type { GameOutcome } from '../chess/rules'

/** What a bot reacts to. Swings come from the bot's own engine score between its turns. */
export type BotEvent =
  | 'greet'
  | 'botCaptures'
  | 'playerCaptures'
  | 'botChecks'
  | 'playerChecks'
  | 'playerBlunder'
  | 'playerStrong'
  | 'botWins'
  | 'botLoses'
  | 'draw'
  | 'idle'
export type Mood = 'happy' | 'upset' | 'calm'

export const moodOf: Record<BotEvent, Mood> = {
  greet: 'happy',
  botCaptures: 'happy',
  playerCaptures: 'upset',
  botChecks: 'happy',
  playerChecks: 'upset',
  playerBlunder: 'happy',
  playerStrong: 'upset',
  botWins: 'happy',
  botLoses: 'upset',
  draw: 'calm',
  idle: 'calm',
}

/** Higher wins when two reactions come close together. */
export const priorityOf: Record<BotEvent, number> = {
  greet: 1,
  idle: 0,
  botCaptures: 1,
  playerCaptures: 1,
  botChecks: 1,
  playerChecks: 1,
  playerBlunder: 2,
  playerStrong: 2,
  botWins: 3,
  botLoses: 3,
  draw: 3,
}

/** How a bot sounds and moves: `voice` is the pitch of its talking blips, `happy`/`upset` are CSS animations. */
export type Persona = { voice: number; happy: string; upset: string; lines: Record<BotEvent, string[]> }

export const personas: Record<string, Persona> = {
  pebble: {
    voice: 900,
    happy: 'bot-wobble',
    upset: 'bot-shake',
    lines: {
      greet: ["Hi! I just learned how the horsey moves. Let's play!", 'Hello! Be gentle, okay?'],
      botCaptures: ['Ooh, I got one!', 'Yay, a piece for me!'],
      playerCaptures: ['Hey, I was using that!', 'Oops… where did my piece go?'],
      botChecks: ['Check! Did I do that right?', 'Check! …I think?'],
      playerChecks: ['Eek! My king!', 'Uh oh, check!'],
      playerBlunder: ['Wait, is that piece free?', 'Ooh, did you mean to do that?'],
      playerStrong: ['Wow, how did you see that?', 'Hmm, this looks tricky…'],
      botWins: ['I won?! I actually won!', 'Yay! Good game!'],
      botLoses: ['You got me! Good game!', 'Aww. Can we play again?'],
      draw: ['A tie! Everybody wins!', 'Draw! That was fun.'],
      idle: ['Hmm, which piece should I move…', 'I like this square.', 'Is it my turn? Oh, it was.'],
    },
  },
  maple: {
    voice: 720,
    happy: 'bot-gallop',
    upset: 'bot-shake',
    lines: {
      greet: ["Hey! Homework's done, let's play.", 'Hi! Ready for a game?'],
      botCaptures: ["Thanks, I'll take that!", 'Got it!'],
      playerCaptures: ["Oof, didn't see that coming.", 'Fair trade? …Not really.'],
      botChecks: ['Check!', 'Check, your move!'],
      playerChecks: ['Whoa, okay, check.', 'Hey, leave my king alone!'],
      playerBlunder: ['Hmm, that might have been a slip.', 'Are you sure about that one?'],
      playerStrong: ['Nice move. Really nice.', "Okay, you're good at this."],
      botWins: ['GG! That was a close one.', 'Good game! Rematch?'],
      botLoses: ['GG, you earned that!', "You win! Next time I'm practicing more."],
      draw: ["A draw. I'll take it!", 'Even match. Good game!'],
      idle: ["Let's see…", 'Knights are my favorite.', 'Hmm, interesting.'],
    },
  },
  blaze: {
    voice: 640,
    happy: 'bot-flare',
    upset: 'bot-shake',
    lines: {
      greet: ['Let’s go! Your king had better be ready.', 'No time for defense. Attack!'],
      botCaptures: ['Burned it!', "That's mine now!"],
      playerCaptures: ['Grr! Fine, take it!', 'That only makes me angrier!'],
      botChecks: ['CHECK! Feel the heat!', 'Check! Run, king, run!'],
      playerChecks: ["Ha! Is that all you've got?", "Check? I don't care, I'm attacking!"],
      playerBlunder: ["Ooh, a gift! Don't mind if I do.", 'You left the door open!'],
      playerStrong: ['Hot move. Very hot.', 'Okay, that one stung.'],
      botWins: ['Total meltdown! Good game!', 'Too hot to handle!'],
      botLoses: ['Ugh! I went out in a blaze. Good game.', 'You put out the fire. Respect.'],
      draw: ['A draw?! Boring! …Good game though.', "We'll settle this next time."],
      idle: ['Charge!', "Where's your king hiding?", 'More attackers, more fun!'],
    },
  },
  bastion: {
    voice: 380,
    happy: 'bot-thud',
    upset: 'bot-shake',
    lines: {
      greet: ['Greetings. My walls are ready.', 'Let us begin. Patiently.'],
      botCaptures: ['A fair trade, for me.', 'The wall holds, and takes.'],
      playerCaptures: ['A small crack. I will repair it.', 'Hmm. A loss, but the castle stands.'],
      botChecks: ['Check. Calmly.', 'Your king is not safe here.'],
      playerChecks: ['My king will find shelter.', 'The walls will hold.'],
      playerBlunder: ['You have left a weakness.', 'That gap will cost you.'],
      playerStrong: ['A strong move. I must be careful.', 'You found a way through. Impressive.'],
      botWins: ['The fortress stands. Well played.', 'Patience wins again. Good game.'],
      botLoses: ['The walls have fallen. Well played.', 'You broke through. Good game.'],
      draw: ['A quiet draw. Very sensible.', 'Neither side broke. A fair result.'],
      idle: ['Slowly…', 'Safety first.', 'No need to rush.'],
    },
  },
  // Castle Kyle and Castle Carl share one rook body. Each line names who's talking.
  twins: {
    voice: 560,
    happy: '', // their two heads react on their own
    upset: '',
    lines: {
      greet: ["Kyle: We're the Castle twins! I'm Kyle.\nCarl: …and I'm Carl. Hi.", 'Kyle: Two heads, one rook!\nCarl: Please go easy on us.'],
      botCaptures: ['Kyle: Gotcha!\nCarl: Sorry, sorry.', "Kyle: That one's ours!\nCarl: We'll take good care of it."],
      playerCaptures: ["Kyle: Hey!\nCarl: Fair's fair, Kyle.", 'Carl: Nice catch!\nKyle: Whose side are you on?!'],
      botChecks: ['Kyle: Check!\nCarl: Is your king okay?', 'Kyle: Check, check, check!\nCarl: Once is enough, Kyle.'],
      playerChecks: ['Kyle: Ow!\nCarl: We probably deserved that.', "Carl: Ooh, good check.\nKyle: Don't encourage them!"],
      playerBlunder: ["Kyle: A blunder! Yes!\nCarl: Oh no… I'm so sorry.", 'Kyle: Did you see that, Carl?!\nCarl: I did. It hurt to watch.'],
      playerStrong: ['Carl: Wow, great move!\nKyle: …Fine. It was good.', "Kyle: Hmph.\nCarl: Don't sulk, Kyle. That was a great move."],
      botWins: ["Kyle: We won! We won!\nCarl: Good game. You'll get us next time.", 'Kyle: Two heads beat one!\nCarl: Want a rematch?'],
      botLoses: ['Carl: You did it! Well played!\nKyle: Traitor.', 'Kyle: Noooo!\nCarl: Congratulations, really.'],
      draw: ["Kyle: A draw?\nCarl: Everybody's happy!\nKyle: I'm not.", 'Carl: A fair result.\nKyle: Boring!'],
      idle: [
        'Kyle: Left!\nCarl: Right!\nKyle: …Fine, forward.',
        'Carl: Are you okay over there?',
        "Kyle: I've got a plan.\nCarl: You never have a plan.",
      ],
    },
  },
  pip: {
    voice: 680,
    happy: '', // Pip hops and frowns with his own face
    upset: '',
    lines: {
      greet: ["Hi, it's me, Pip! This time we play for real!", "Ready? I'll still cheer for your good moves!"],
      botCaptures: ['Got it! Remember to check what’s protected!', 'Mine! Watch your loose pieces!'],
      playerCaptures: ["Nice capture! That's the spirit!", 'Aw, good catch!'],
      botChecks: ['Check! Can you find the safe square?', 'Check! Take your time.'],
      playerChecks: ['Ooh, check! Nicely done!', 'Eep! Check!'],
      playerBlunder: ['Hmm, I think that was a blunder! Look again next time.', 'Careful! That one gives something away.'],
      playerStrong: ["Wow! That's a great move!", 'Ooh, nice one! I did not see that.'],
      botWins: ['Good game! Want to review it with me?', "I win this time! You're getting better!"],
      botLoses: ["You beat me! I'm so proud!", 'Great game! You really earned that!'],
      draw: ['A draw! Well played!', 'Even! That was a good fight.'],
      idle: ["Hmm, what's your plan here?", "Think about your opponent's threats!", 'Every move counts!'],
    },
  },
  'evil-pip': {
    voice: 300,
    happy: 'bot-gloat',
    upset: 'bot-shake',
    lines: {
      greet: ["Pip is too nice. I am not. Let's begin.", 'Welcome to your doom.'],
      botCaptures: ['Mine now.', 'Another piece for my collection.'],
      playerCaptures: ["You'll pay for that!", 'Impossible! …Lucky move.'],
      botChecks: ['Check! Tremble!', 'Check. There is no escape.'],
      playerChecks: ['How DARE you check me!', 'A mere scratch.'],
      playerBlunder: ['Ah, a blunder. Delicious.', 'You walked right into it.'],
      playerStrong: ['What?! Who taught you that? Pip?!', 'Hmph. Not bad… for a hero.'],
      botWins: ['Victory is mine. Obviously.', "As expected. Come back when you're stronger."],
      botLoses: ["NOOO! This isn't over!", 'Curses! You beat me… this time.'],
      draw: ["A draw?! I'll get you next time!", 'Hmph. A stalemate of wills.'],
      idle: ['Your pieces look lonely.', 'I see everything.', 'Your king looks nervous.'],
    },
  },
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
/** Engine-score swings (centipawns, bot's side) between the bot's turns that count as your blunder or strong move. */
export const BLUNDER_SWING = 250
export const STRONG_SWING = -200
/** How often a bot comments on its own quiet move. */
const IDLE_CHANCE = 0.2

/** The reaction to a finished game. */
export function outcomeEvent(outcome: GameOutcome, botColor: Color): BotEvent {
  if (outcome.result === '1/2-1/2') return 'draw'
  return (outcome.result === '1-0') === (botColor === 'w') ? 'botWins' : 'botLoses'
}

/** The reaction to a move, if any: pieces taken (not pawns), checks, and now and then a remark. */
export function moveEvent(move: Move, botColor: Color, rng: () => number): BotEvent | null {
  const byBot = move.color === botColor
  if (move.captured && VALUE[move.captured] >= 3) return byBot ? 'botCaptures' : 'playerCaptures'
  if (move.san.includes('+')) return byBot ? 'botChecks' : 'playerChecks'
  return byBot && rng() < IDLE_CHANCE ? 'idle' : null
}

/** The reaction to the bot's engine score moving between its turns. */
export function swingEvent(before: number, after: number): BotEvent | null {
  const swing = after - before
  return swing >= BLUNDER_SWING ? 'playerBlunder' : swing <= STRONG_SWING ? 'playerStrong' : null
}

/** One of the bot's lines for the event, not the one it just said. */
export function lineFor(persona: Persona, event: BotEvent, rng: () => number, last = '') {
  const options = persona.lines[event].filter((l) => l !== last)
  return options[Math.floor(rng() * options.length)] ?? persona.lines[event][0]
}
