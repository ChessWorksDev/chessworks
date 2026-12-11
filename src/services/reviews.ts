import type { Move } from 'chess.js'
import { gameAccuracy, type ReviewedMove } from '../features/review/classify'
import { supabase } from './supabase/client'

/** Your saved review of an online game, or null if you haven't reviewed it (or can't load it). */
export async function loadReview(gameId: string): Promise<ReviewedMove[] | null> {
  if (!supabase) return null
  const { data } = await supabase.from('game_reviews').select('analysis_data').eq('game_id', gameId).maybeSingle()
  return (data?.analysis_data as ReviewedMove[] | undefined) ?? null
}

/** Saves (or replaces) your review of a finished online game. Saving is best effort: a failure only means re-analysing later. */
export async function saveReview(gameId: string, history: Pick<Move, 'color'>[], reviews: ReviewedMove[]) {
  if (!supabase) return
  const { data } = await supabase.auth.getUser()
  if (!data.user) return
  const acc = gameAccuracy(history, reviews)
  await supabase
    .from('game_reviews')
    .upsert(
      {
        game_id: gameId,
        user_id: data.user.id,
        analysis_data: reviews,
        white_accuracy: acc.w,
        black_accuracy: acc.b,
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'game_id,user_id' },
    )
}
