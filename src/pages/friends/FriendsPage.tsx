import { useEffect, useId, useState, type ReactNode } from 'react'
import { AccountGate } from '../../components/account/AccountGate'
import { ColorChoice, type ColorPreference } from '../../components/game/ColorChoice'
import { RatedChoice } from '../../components/game/RatedChoice'
import { TimeControlPicker } from '../../components/game/TimeControlPicker'
import { ChallengeCard } from '../../components/social/ChallengeCard'
import { Avatar } from '../../components/ui/Avatar'
import { Field } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { PageHeader } from '../../components/ui/PageHeader'
import { buttonClass, cardClass } from '../../components/ui/styles'
import type { TimeControl } from '../../features/chess/timeControls'
import { challenge } from '../../services/multiplayer/online'
import { supabase } from '../../services/supabase/client'
import { useAuth } from '../../stores/auth'
import { social, useSocial, type Person } from '../../stores/social'

type Found = { id: string; username: string; avatar_url: string | null; rating: number }

/** Runs an action with a busy flag and a plain-words error. */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

function PlayerRow({ name, avatar, rating, online, children }: { name: string; avatar: string | null; rating: number; online?: boolean; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span className="relative">
        <Avatar name={name} avatar={avatar} />
        {online !== undefined && (
          <span className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-white ${online ? 'bg-brand-600' : 'bg-gray-300'}`} aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{name}</span>
        <span className="block text-sm text-ink-muted">
          Rating {Math.round(rating)}
          {online !== undefined && ` · ${online ? 'Online' : 'Offline'}`}
        </span>
      </span>
      {children && <span className="flex flex-wrap gap-2">{children}</span>}
    </li>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={`${cardClass} p-5`} aria-labelledby={id}>
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Search({ people }: { people: Person[] }) {
  const me = useAuth().user?.id
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const { busy, error, run } = useAction()

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2 || !supabase) return
    // Usernames are letters, numbers, - and _ only; anything else can't match, and _ is escaped for LIKE.
    const pattern = `${term.replace(/[^A-Za-z0-9_-]/g, '').replace(/_/g, '\\_')}%`
    const timer = setTimeout(async () => {
      const { data } = await supabase!.from('profiles').select('id, username, avatar_url, rating').ilike('username', pattern).order('username').limit(10)
      setFound(((data ?? []) as Found[]).filter((p) => p.id !== me))
    }, 250)
    return () => clearTimeout(timer)
  }, [q, me])

  const relation = (id: string) => people.find((p) => p.id === id)?.relation
  return (
    <Section title="Find players">
      <div className="mt-3">
        <Field id="player-search" label="Username" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Type at least 2 letters" />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {found && q.trim().length >= 2 && (
        <ul className="divide-y divide-gray-100" aria-label="Search results">
          {found.length === 0 && <li className="py-3 text-sm text-ink-muted">No players start with "{q.trim()}".</li>}
          {found.map((p) => {
            const r = relation(p.id)
            return (
              <PlayerRow key={p.id} name={p.username} avatar={p.avatar_url} rating={p.rating}>
                {r === 'friend' ? (
                  <span className="text-sm text-ink-muted">Friends</span>
                ) : r === 'outgoing' ? (
                  <span className="text-sm text-ink-muted">Request sent</span>
                ) : r === 'blocked' ? (
                  <span className="text-sm text-ink-muted">Blocked</span>
                ) : (
                  <button type="button" className={buttonClass('primary', 'sm')} disabled={busy} onClick={() => void run(() => social.sendRequest(p.id))}>
                    {r === 'incoming' ? 'Accept request' : 'Add friend'}
                  </button>
                )}
              </PlayerRow>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

function ChallengeDialog({ friend, onClose }: { friend: Person; onClose: () => void }) {
  const [tc, setTc] = useState<TimeControl | null>({ initialMs: 600_000, incrementMs: 0 })
  const [rated, setRated] = useState(true)
  const [color, setColor] = useState<ColorPreference>('random')
  const { busy, error, run } = useAction()
  return (
    <Modal open onClose={onClose} title={`Challenge ${friend.username}`}>
      <div className="mt-4 space-y-5">
        <TimeControlPicker value={tc} onChange={setTc} />
        <RatedChoice value={rated} onChange={setRated} />
        <ColorChoice value={color} onChange={setColor} />
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className={buttonClass()}
            disabled={!tc || busy}
            onClick={() =>
              void run(async () => {
                await challenge(friend.id, tc!, rated, color)
                await social.refresh()
                onClose()
              })
            }
          >
            {busy ? 'Sending…' : 'Send challenge'}
          </button>
          <button type="button" className={buttonClass('secondary')} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  )
}

function Friends() {
  const s = useSocial()
  const me = useAuth().user?.id
  const [challenging, setChallenging] = useState<Person | null>(null)
  const [confirm, setConfirm] = useState<{ person: Person; kind: 'remove' | 'block' } | null>(null)
  const { busy, error, run } = useAction()
  const by = (relation: Person['relation']) => s.people.filter((p) => p.relation === relation)
  const friends = by('friend').sort((a, b) => Number(b.online) - Number(a.online))
  const incomingChallenges = s.challenges.filter((c) => c.to_id === me)
  const sentChallenges = s.challenges.filter((c) => c.from_id === me)

  return (
    <>
      <PageHeader title="Friends" description="Add friends, see who's online, and challenge them to a game." />
      {s.error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {s.error}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {(incomingChallenges.length > 0 || sentChallenges.length > 0) && (
            <Section title="Challenges">
              <ul className="mt-2 divide-y divide-gray-100">
                {[...incomingChallenges, ...sentChallenges].map((c) => (
                  <li key={c.id} className="py-3">
                    <ChallengeCard challenge={c} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {by('incoming').length > 0 && (
            <Section title="Friend requests">
              <ul className="divide-y divide-gray-100">
                {by('incoming').map((p) => (
                  <PlayerRow key={p.id} name={p.username} avatar={p.avatar_url} rating={p.rating}>
                    <button type="button" className={buttonClass('primary', 'sm')} disabled={busy} onClick={() => void run(() => social.respond(p.id, true))}>
                      Accept
                    </button>
                    <button type="button" className={buttonClass('secondary', 'sm')} disabled={busy} onClick={() => void run(() => social.respond(p.id, false))}>
                      Decline
                    </button>
                  </PlayerRow>
                ))}
              </ul>
            </Section>
          )}
          <Section title={`Your friends${friends.length ? ` (${friends.length})` : ''}`}>
            {!s.loaded ? (
              <p role="status" className="mt-2 text-ink-muted">
                Loading…
              </p>
            ) : friends.length === 0 ? (
              <p className="mt-2 text-ink-muted">No friends yet. Find players by username and send them a request.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {friends.map((p) => (
                  <PlayerRow key={p.id} name={p.username} avatar={p.avatar_url} rating={p.rating} online={p.online}>
                    <button type="button" className={buttonClass('primary', 'sm')} onClick={() => setChallenging(p)}>
                      Challenge
                    </button>
                    <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => setConfirm({ person: p, kind: 'remove' })}>
                      Remove
                    </button>
                    <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => setConfirm({ person: p, kind: 'block' })}>
                      Block
                    </button>
                  </PlayerRow>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <div className="space-y-6">
          <Search people={s.people} />
          {by('outgoing').length > 0 && (
            <Section title="Requests you sent">
              <ul className="divide-y divide-gray-100">
                {by('outgoing').map((p) => (
                  <PlayerRow key={p.id} name={p.username} avatar={p.avatar_url} rating={p.rating}>
                    <button type="button" className={buttonClass('secondary', 'sm')} disabled={busy} onClick={() => void run(() => social.remove(p.id))}>
                      Cancel
                    </button>
                  </PlayerRow>
                ))}
              </ul>
            </Section>
          )}
          {by('blocked').length > 0 && (
            <Section title="Blocked">
              <p className="mt-1 text-sm text-ink-muted">They can't send you requests or challenges, or be matched with you.</p>
              <ul className="divide-y divide-gray-100">
                {by('blocked').map((p) => (
                  <PlayerRow key={p.id} name={p.username} avatar={p.avatar_url} rating={p.rating}>
                    <button type="button" className={buttonClass('secondary', 'sm')} disabled={busy} onClick={() => void run(() => social.unblock(p.id))}>
                      Unblock
                    </button>
                  </PlayerRow>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>

      {challenging && <ChallengeDialog friend={challenging} onClose={() => setChallenging(null)} />}
      <Modal open={confirm !== null} onClose={() => setConfirm(null)} title={confirm?.kind === 'block' ? `Block ${confirm.person.username}?` : `Remove ${confirm?.person.username}?`}>
        <p className="mt-2 text-ink-muted">
          {confirm?.kind === 'block'
            ? "You'll stop being friends. They won't be able to send you requests or challenges, or be matched with you. They aren't told."
            : 'You can send a new friend request later.'}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            className={buttonClass()}
            onClick={() => {
              const c = confirm!
              setConfirm(null)
              void run(() => (c.kind === 'block' ? social.block(c.person.id) : social.remove(c.person.id)))
            }}
          >
            {confirm?.kind === 'block' ? 'Block' : 'Remove'}
          </button>
          <button type="button" className={buttonClass('secondary')} onClick={() => setConfirm(null)}>
            Cancel
          </button>
        </div>
      </Modal>
    </>
  )
}

export function FriendsPage() {
  return (
    <AccountGate title="Friends" description="Add friends, see who's online, and challenge them to a game.">
      <Friends />
    </AccountGate>
  )
}
