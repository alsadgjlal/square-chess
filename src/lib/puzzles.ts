
import { Chess } from 'chess.js'

export interface LichessPuzzle {
  id: string
  rating: number
  plays: number
  themes: string[]
  initialPly: number
  solution: string[]
  fen: string
  sideToMove: 'w' | 'b'
}

export interface PuzzleBatchItem {
  puzzle: {
    id: string
    rating: number
    plays: number
    themes: string[]
    initialPly: number
    solution: string[]
  }
  game: {
    pgn: string
  }
}

export async function fetchPuzzles(count = 10): Promise<LichessPuzzle[]> {
  const response = await fetch(
    `https://lichess.org/api/puzzle/batch/mix?difficulty=easier&nb=${count}`,
    { headers: { Accept: 'application/json' } }
  )

  if (!response.ok) {
    throw new Error(`Lichess error: ${response.status}`)
  }

  const data = await response.json()
  const items: PuzzleBatchItem[] = Array.isArray(data)
    ? data
    : data.puzzles || []

  return items.map(item => {
    const fullGame = new Chess()
    fullGame.loadPgn(item.game.pgn)

    const moves = fullGame.history({ verbose: true })
    const position = new Chess()

    moves.slice(0, item.puzzle.initialPly + 1).forEach(move => {
      position.move(move)
    })

    return {
      id: item.puzzle.id,
      rating: item.puzzle.rating,
      plays: item.puzzle.plays,
      themes: item.puzzle.themes || [],
      initialPly: item.puzzle.initialPly,
      solution: item.puzzle.solution,
      fen: position.fen(),
      sideToMove: position.turn()
    }
  }).filter(puzzle => puzzle.solution.length > 0)
}

export function classifyThemes(themes: string[]) {
  const groups: Record<string, string[]> = {}

  for (const theme of themes) {
    const category = getThemeCategory(theme)
    if (!groups[category]) groups[category] = []
    groups[category].push(theme)
  }

  return groups
}

export function getThemeCategory(theme: string): string {
  const t = theme.toLowerCase()

  if (t.includes('mate')) return 'checkmate'
  if (t.includes('endgame') || t.includes('pawnendgame')) return 'endgame'
  if (t.includes('opening')) return 'opening'
  if (t.includes('middlegame')) return 'middlegame'
  if (t.includes('defense') || t.includes('defensive')) return 'defense'
  if (t.includes('sacrifice')) return 'sacrifice'
  if (
    t.includes('fork') ||
    t.includes('pin') ||
    t.includes('skewer') ||
    t.includes('discovered') ||
    t.includes('doublecheck') ||
    t.includes('attraction') ||
    t.includes('deflection') ||
    t.includes('interference') ||
    t.includes('trapped') ||
    t.includes('hanging')
  ) return 'tactics'

  return 'other'
}

