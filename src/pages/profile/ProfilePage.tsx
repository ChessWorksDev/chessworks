import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AvatarPicker } from '../../components/account/AvatarPicker'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { PageHeader } from '../../components/ui/PageHeader'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { winRate, type Profile } from '../../features/account/profile'
import { AccountError, auth, useAuth } from '../../stores/auth'
import { setGuestName, useGuestName, validateGuestName } from '../../stores/guestIdentity'

export function ProfilePage() {
  const { status, profile, profileError } = useAuth()
  if (status === 'loading') return <PageHeader title="Profile" description="Loading…" />
  if (status !== 'signedIn') return <GuestProfile />
  if (!profile) {
    return (
      <>
        <PageHeader title="Profile" />
        {profileError ? (
          <div role="alert" className={`${cardClass} p-6`}>
            <p>Couldn't load your profile.</p>
            <div className="mt-4 flex gap-3">
              <button type="button" className={buttonClass()} onClick={() => auth.retryProfile()}>
                Try again
              </button>
              <button type="button" className={buttonClass('secondary')} onClick={() => void auth.signOut().catch(() => {})}>
                Log out
              </button>
            </div>
          </div>
        ) : (
          <p role="status">Loading your profile…</p>
        )}
      </>
    )
  }
  return <AccountProfile profile={profile} />
}

const joined = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })

function AccountProfile({ profile }: { profile: Profile }) {
  const [avatar, setAvatar] = useState(profile.avatar_url)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const rate = winRate(profile)
  // Glicko-2: a high rating deviation means the rating is still a rough estimate.
  const provisional = profile.rating_deviation >= 110
  const stats: [string, string][] = [
    ['Games', String(profile.games_played)],
    ['Wins', String(profile.wins)],
    ['Losses', String(profile.losses)],
    ['Draws', String(profile.draws)],
    ['Win rate', rate === null ? '–' : `${rate}%`],
  ]

  async function saveAvatar() {
    setBusy(true)
    try {
      await auth.updateAvatar(avatar)
      setStatus({ ok: true, text: 'Avatar saved.' })
    } catch (e) {
      setStatus({ ok: false, text: e instanceof AccountError ? e.message : "Couldn't save. Try again." })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Profile" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className={`${cardClass} p-6`} aria-labelledby="profile-name">
          <div className="flex items-center gap-4">
            <Avatar name={profile.username} avatar={profile.avatar_url} className="size-16 text-2xl" />
            <div className="min-w-0">
              <h2 id="profile-name" className="truncate text-xl font-bold">
                {profile.username}
              </h2>
              <p className="text-sm text-ink-muted">Joined {joined(profile.created_at)}</p>
            </div>
          </div>

          <div className="mt-6 rounded-lg bg-brand-50 p-4">
            <p className="text-sm font-semibold text-brand-800">Overall rating</p>
            <p className="mt-1 text-3xl font-extrabold">
              {Math.round(profile.rating)}
              {provisional && <span className="ml-2 align-middle text-sm font-medium text-ink-muted">provisional</span>}
            </p>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {stats.map(([label, value]) => (
              <div key={label} className="rounded-lg border border-gray-200 p-3 text-center">
                <dt className="text-xs font-medium text-ink-muted">{label}</dt>
                <dd className="mt-0.5 text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-ink-muted">
            Stats count every finished online game against another account; your rating changes only in rated ones. Bot and
            friend-room games don't count. <Link to="/history" className="underline">See your games</Link>.
          </p>
        </section>

        <div className="space-y-6">
          <section className={`${cardClass} p-6`} aria-labelledby="avatar-heading">
            <h2 id="avatar-heading" className="sr-only">
              Avatar
            </h2>
            <AvatarPicker name={profile.username} value={avatar} onChange={(v) => (setAvatar(v), setStatus(null))} />
            <div className="mt-4 flex items-center gap-3">
              <button type="button" className={buttonClass()} disabled={busy || avatar === profile.avatar_url} onClick={() => void saveAvatar()}>
                {busy ? 'Saving…' : 'Save avatar'}
              </button>
              <p role="status" className={`text-sm ${status?.ok ? 'text-brand-700' : 'text-red-700'}`}>
                {status?.text}
              </p>
            </div>
          </section>

          <section className={`${cardClass} p-6`} aria-labelledby="account-heading">
            <h2 id="account-heading" className="text-lg font-bold">
              Account
            </h2>
            <p className="mt-2 text-sm text-ink-muted">ChessWorks has no email for you, so write your password down somewhere safe.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/change-password" className={buttonClass('secondary')}>
                Change password
              </Link>
              <button type="button" className={buttonClass('secondary')} onClick={() => void auth.signOut().catch(() => {})}>
                Log out
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

function GuestProfile() {
  const guestName = useGuestName()
  const [draft, setDraft] = useState(guestName)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  function save(e: FormEvent) {
    e.preventDefault()
    const error = validateGuestName(draft)
    if (error) return setMessage({ ok: false, text: error })
    setGuestName(draft)
    setDraft(draft.trim())
    setMessage({ ok: true, text: 'Display name saved on this device.' })
  }

  return (
    <>
      <PageHeader title="Profile" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={`${cardClass} p-6`} aria-labelledby="guest-identity">
          <div className="flex items-center gap-4">
            <Avatar name={guestName} className="size-16 text-2xl" />
            <div>
              <h2 id="guest-identity" className="text-xl font-bold">
                {guestName}
              </h2>
              <Badge>Guest player</Badge>
            </div>
          </div>

          <form onSubmit={save} className="mt-6" noValidate>
            <label htmlFor="guest-name" className="block text-sm font-semibold">
              Display name
            </label>
            <p id="guest-name-help" className="mt-0.5 text-sm text-ink-muted">
              2 to 20 letters, numbers, spaces, - or _. Don't use your real name.
            </p>
            <div className="mt-2 flex gap-2">
              <input
                id="guest-name"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  setMessage(null)
                }}
                maxLength={20}
                autoComplete="off"
                aria-describedby="guest-name-help guest-name-status"
                aria-invalid={message ? !message.ok : undefined}
                className="h-11 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
              />
              <button type="submit" className={buttonClass('primary')}>
                Save
              </button>
            </div>
            <p id="guest-name-status" role="status" className={`mt-2 min-h-5 text-sm ${message?.ok ? 'text-brand-700' : 'text-red-700'}`}>
              {message?.text}
            </p>
          </form>

          <p className="mt-2 text-sm text-ink-muted">
            Guest names are stored only in this browser. Nothing about you is sent to a server, and guest games are not
            shown on public profiles or leaderboards.
          </p>
        </section>

        <section className={`${cardClass} p-6`} aria-labelledby="account-cta">
          <h2 id="account-cta" className="text-xl font-bold">
            Want a permanent profile?
          </h2>
          <p className="mt-2 text-ink-muted">
            A free account adds a rating, stats, game history, friends and leaderboard placement.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/signup" className={buttonClass('primary')}>
              Sign up
            </Link>
            <Link to="/login" className={buttonClass('secondary')}>
              Log in
            </Link>
          </div>
        </section>
      </div>
    </>
  )
}
