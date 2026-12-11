import { Link } from 'react-router-dom'
import { Chessboard } from '../../components/chessboard/Chessboard'
import { PlayModeCards } from '../../components/play/PlayModeCards'
import { Icon } from '../../components/ui/Icon'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { Avatar } from '../../components/ui/Avatar'
import { winRate, type Profile } from '../../features/account/profile'
import { useAuth } from '../../stores/auth'
import { useGuestName } from '../../stores/guestIdentity'

const freeFeatures = ['Play computer bots', 'Play friends with a private room code', 'Pick time controls, boards and pieces', 'Review the game you just played']
const accountFeatures = ['Online matchmaking', 'One overall rating', 'Leaderboards and tournaments', 'Friends list and challenges', 'Saved game history and reviews']

function AccountSummary({ profile }: { profile: Profile }) {
  const rate = winRate(profile)
  return (
    <section className={`${cardClass} p-6`} aria-labelledby="account-summary">
      <div className="flex items-center gap-3">
        <Avatar name={profile.username} avatar={profile.avatar_url} className="size-12 text-xl" />
        <div>
          <h2 id="account-summary" className="text-xl font-bold">
            {profile.username}
          </h2>
          <Link to="/profile" className="text-sm font-medium text-brand-700 underline">
            View profile
          </Link>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Rating', String(Math.round(profile.rating))],
          ['Games', String(profile.games_played)],
          ['W / L / D', `${profile.wins} / ${profile.losses} / ${profile.draws}`],
          ['Win rate', rate === null ? '–' : `${rate}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-200 p-3">
            <dt className="text-xs font-medium text-ink-muted">{label}</dt>
            <dd className="mt-0.5 text-lg font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link to="/play/online" className={buttonClass('primary', 'sm')}>
          Play online
        </Link>
        <Link to="/friends" className={buttonClass('secondary', 'sm')}>
          Friends
        </Link>
      </div>
    </section>
  )
}

export function HomePage() {
  const guestName = useGuestName()
  const { profile } = useAuth()

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-2xl bg-brand-800 text-white shadow-sm">
        <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_300px]">
          <div>
            <p className="text-sm font-medium text-brand-200">Welcome{profile ? ' back' : ''}, {profile?.username ?? guestName}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Play chess. No sign-up needed.</h1>
            <p className="mt-3 max-w-xl text-brand-100">
              Challenge a computer bot or send a friend a room code and play right away. Make an account only when you
              want ratings, matchmaking and friends.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/bots" className={buttonClass('inverse', 'lg')}>
                <Icon name="bot" /> Play a Bot
              </Link>
              <Link to="/play/friend" className={buttonClass('outlineInverse', 'lg')}>
                <Icon name="friends" /> Play a Friend
              </Link>
            </div>
            <p className="mt-4 text-sm text-brand-200">
              No account needed. Sharing one screen? You can also{' '}
              <Link to="/play/local" className="font-semibold text-white underline">
                play two players on this device
              </Link>
              .
            </p>
          </div>
          <div className="mx-auto w-full max-w-[300px]" aria-hidden="true">
            <Chessboard fen="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" />
          </div>
        </div>
      </section>

      <section aria-labelledby="ways-to-play">
        <h2 id="ways-to-play" className="mb-4 text-xl font-bold">
          Ways to play
        </h2>
        <PlayModeCards order={['bot', 'friend', 'online']} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        {profile ? <AccountSummary profile={profile} /> : (
        <section className={`${cardClass} p-6`} aria-labelledby="account-question">
          <h2 id="account-question" className="text-xl font-bold">
            Do I need an account?
          </h2>
          <p className="mt-1 text-ink-muted">No. Accounts are only for competitive and social features.</p>
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="font-semibold text-brand-800">Free as a guest</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {freeFeatures.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Icon name="check" className="size-5 shrink-0 text-brand-600" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold">With a free account</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {accountFeatures.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Icon name="lock" className="size-5 shrink-0 text-ink-muted" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-5 text-sm text-ink-muted">
            Guests never give an email, password or real name. You play as <strong className="text-ink">{guestName}</strong>
            , which you can change on your <Link to="/profile" className="font-medium text-brand-700 underline">profile</Link>.
          </p>
        </section>
        )}

        <section className={`${cardClass} flex flex-col p-6`} aria-labelledby="recent-games">
          <h2 id="recent-games" className="text-xl font-bold">
            Recent games
          </h2>
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <Icon name="history" className="size-10 text-gray-300" />
            <p className="mt-3 text-ink-muted">Guest games aren't saved after you leave.</p>
            <p className="mt-1 text-sm text-ink-muted">Saved game history comes with free accounts.</p>
          </div>
        </section>
      </div>
    </div>
  )
}
