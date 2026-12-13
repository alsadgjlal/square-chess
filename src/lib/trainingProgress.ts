import { supabase } from './supabase'

export interface PuzzleAttempt {
  puzzleId: string
  puzzleRating: number
  themes: string[]
  wasCorrect: boolean
  usedHint: boolean
  elapsedSeconds: number
}

export async function recordPuzzleAttempt(attempt: PuzzleAttempt) {
  const { data: sessionData } = await supabase.auth.getSession()
  const user = sessionData.session?.user

  if (!user) {
    throw new Error('سجّل الدخول أولاً لحفظ تقدمك.')
  }

  const { error } = await supabase.rpc('record_training_attempt', {
    p_puzzle_id: attempt.puzzleId,
    p_puzzle_rating: attempt.puzzleRating,
    p_themes: attempt.themes,
    p_was_correct: attempt.wasCorrect,
    p_used_hint: attempt.usedHint,
    p_elapsed_seconds: attempt.elapsedSeconds
  })

  if (error) throw error
}

export async function getTrainingProgress() {
  const { data: sessionData } = await supabase.auth.getSession()
  const user = sessionData.session?.user

  if (!user) return []

  const { data, error } = await supabase
    .from('training_skill_ratings')
    .select('skill_key, rating, attempts, correct, updated_at')
    .eq('user_id', user.id)
    .order('rating', { ascending: false })

  if (error) throw error

  return data ?? []
}
