import type { Bot } from '../../features/bots/bots'
import { Piece } from '../chessboard/Piece'
import { EvilPip, Pip } from '../pip/Pip'
import { RookTwins } from './RookTwins'

/** A bot's avatar: its signature piece (or Pip himself) on its color. */
export function BotAvatar({ bot, className = 'size-9' }: { bot: Bot; className?: string }) {
  const a = bot.avatar
  return (
    <span className={`${className} grid shrink-0 place-items-center rounded-md p-1`} style={{ background: a.color }} aria-hidden="true">
      {'twins' in a ? (
        <RookTwins />
      ) : 'pip' in a ? (
        a.pip === 'evil' ? (
          <EvilPip className="size-full" />
        ) : (
          <Pip className="size-full" />
        )
      ) : (
        <Piece type={a.piece} color="w" set="works" />
      )}
    </span>
  )
}
