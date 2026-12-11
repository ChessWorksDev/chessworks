import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../stores/auth'
import { social, useSocial } from '../../stores/social'
import { ChallengeCard } from './ChallengeCard'

/**
 * On every page: challenges waiting for an answer, and opening the game when a friend accepts yours.
 * Hidden on the pages that already list challenges, and during an online game.
 */
export function ChallengeAlerts() {
  const me = useAuth().user?.id
  const { challenges, startedGame } = useSocial()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    if (!startedGame) return
    void social.openedGame(startedGame)
    navigate(`/online/${startedGame}`)
  }, [startedGame, navigate])

  const incoming = challenges.filter((c) => c.to_id === me)
  if (!incoming.length || pathname === '/friends' || pathname === '/notifications' || pathname.startsWith('/online/')) return null
  return (
    <section aria-label="Challenges for you" className="mb-6 space-y-3 rounded-xl border border-brand-200 bg-brand-50 p-4">
      {incoming.map((c) => (
        <ChallengeCard key={c.id} challenge={c} />
      ))}
    </section>
  )
}
