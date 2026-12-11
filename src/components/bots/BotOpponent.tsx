import type { Persona } from '../../features/bots/chatter'
import type { Bot } from '../../features/bots/bots'
import type { Speech } from '../../features/bots/useBotChatter'
import { Piece } from '../chessboard/Piece'
import { EvilPip, Pip } from '../pip/Pip'
import { RookTwins } from './RookTwins'
import { SpeechBubble } from '../ui/SpeechBubble'
import { cardClass } from '../ui/styles'
import { useTyping } from '../ui/useTyping'

/** The bot across the board: its avatar reacting with its own animation, and what it just said, typed out in its voice. */
export function BotOpponent({ bot, persona, speech }: { bot: Bot; persona: Persona; speech: Speech }) {
  const shown = useTyping(speech.text, persona.voice, speech.id)
  const a = bot.avatar
  const { mood } = speech
  const motion = mood === 'happy' ? persona.happy : mood === 'upset' ? persona.upset : 'bot-bob'

  let face
  if ('twins' in a) {
    face = <RookTwins mood={mood} />
  } else if ('pip' in a && a.pip === 'good') {
    face = (
      <Pip
        level={mood === 'happy' ? 3 : mood === 'upset' ? -2 : 0}
        talking={shown < speech.text.length}
        className="size-full overflow-visible"
      />
    )
  } else if ('pip' in a) {
    face = <EvilPip upset={mood === 'upset'} className="size-full overflow-visible" />
  } else {
    face = <Piece type={a.piece} color="w" set="works" />
  }

  return (
    <section aria-label={`${bot.name}, your opponent`} className={`${cardClass} flex items-center gap-4 p-3`}>
      {/* Keyed by line, so the reaction plays again every time the bot speaks. */}
      <span
        key={speech.id}
        className={`bot-react grid size-16 shrink-0 place-items-center rounded-xl p-1.5 ${motion}`}
        style={{ background: a.color }}
        aria-hidden="true"
      >
        {face}
      </span>
      <SpeechBubble text={speech.text} shown={shown} title={bot.name} />
    </section>
  )
}
