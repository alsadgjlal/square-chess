
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import {
  fetchPuzzles,
  getThemeCategory,
  type LichessPuzzle
} from './lib/puzzles'
import {
  recordPuzzleAttempt,
  getTrainingProgress
} from './lib/trainingProgress'
import './training.css'

const categories = [
  { id: 'all', name: 'الكل', icon: '♟' },
  { id: 'tactics', name: 'تكتيكات', icon: '⚔' },
  { id: 'opening', name: 'افتتاحيات', icon: '♜' },
  { id: 'middlegame', name: 'وسط اللعب', icon: '♛' },
  { id: 'endgame', name: 'نهايات', icon: '♚' },
  { id: 'checkmate', name: 'كش مات', icon: '✦' },
  { id: 'defense', name: 'دفاع', icon: '🛡' },
  { id: 'sacrifice', name: 'تضحيات', icon: '♞' },
  { id: 'other', name: 'مهارات أخرى', icon: '◇' }
]

const files = 'abcdefgh'
const ranks = '87654321'

function Piece({ code }: { code: string }) {
  const color = code[0]
  const type = code[1].toUpperCase()

  return (
    <img
      className="piece-svg"
      src={`/pieces/cburnett/${color}${type}.svg`}
      alt={code}
      draggable={false}
    />
  )
}

function toUci(move: { from: string; to: string; promotion?: string }) {
  return move.from + move.to + (move.promotion || '')
}

export default function Training({ onBack }: { onBack: () => void }) {
  const [puzzles, setPuzzles] = useState<LichessPuzzle[]>([])
  const [puzzleIndex, setPuzzleIndex] = useState(0)
  const [solutionIndex, setSolutionIndex] = useState(0)
  const [category, setCategory] = useState('all')
  const [trainingStarted, setTrainingStarted] = useState(false)
  const [fen, setFen] = useState(new Chess().fen())
  const [selected, setSelected] = useState<string | null>(null)
  const [movingPiece, setMovingPiece] = useState<{
    from: string
    code: string
    dx: number
    dy: number
  } | null>(null)
  const [status, setStatus] = useState('جارٍ تحميل الألغاز...')
  const [loading, setLoading] = useState(true)
  const [solved, setSolved] = useState(false)
  const [usedHint, setUsedHint] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [showSolution, setShowSolution] = useState(false)
  const [attemptStarted, setAttemptStarted] = useState(Date.now())
  const [attemptSaved, setAttemptSaved] = useState(false)
  const [progress, setProgress] = useState<any[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const game = useMemo(() => {
    try {
      return new Chess(fen)
    } catch {
      return new Chess()
    }
  }, [fen])


  const filteredPuzzles = useMemo(() => {
    if (category === 'all') return puzzles
    return puzzles.filter(item =>
      item.themes.some(theme => getThemeCategory(theme) === category)
    )
  }, [puzzles, category])

  const currentPuzzle = filteredPuzzles[puzzleIndex] || filteredPuzzles[0] || null

  const isBlack = currentPuzzle?.sideToMove === 'b'

  const loadBatch = useCallback(async () => {
    setLoading(true)
    setError('')
    setStatus('جارٍ جلب ألغاز حقيقية من Lichess...')
    try {
      const result = await fetchPuzzles(20)
      if (!result.length) throw new Error('لم يتم العثور على ألغاز.')
      setPuzzles(result)
      setPuzzleIndex(0)
      setStatus('اختر نقلة لحل اللغز.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الألغاز')
      setStatus('تعذر تحميل الألغاز')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBatch()
    void getTrainingProgress().then(setProgress).catch(() => setProgress([]))
  }, [loadBatch])

  useEffect(() => {
    if (!currentPuzzle) return
    setFen(currentPuzzle.fen)
    setSolutionIndex(0)
    setSelected(null)
    setSolved(false)
    setUsedHint(false)
    setShowHint(false)
    setShowSolution(false)
    setAttemptSaved(false)
    setAttemptStarted(Date.now())
    setStatus('دورك الآن. ابحث عن أفضل نقلة.')
  }, [currentPuzzle?.id])

  const saveAttempt = useCallback(async (wasCorrect: boolean) => {
    if (!currentPuzzle || attemptSaved) return
    setSaving(true)
    setError('')

    try {
      await recordPuzzleAttempt({
        puzzleId: currentPuzzle.id,
        puzzleRating: currentPuzzle.rating,
        themes: currentPuzzle.themes,
        wasCorrect,
        usedHint,
        elapsedSeconds: Math.max(1, Math.round((Date.now() - attemptStarted) / 1000))
      })
      setAttemptSaved(true)
      const updated = await getTrainingProgress()
      setProgress(updated)
    } catch (err) {
      const detail = err && typeof err === 'object'
        ? [err.message, err.details, err.hint, err.code].filter(Boolean).join(' | ')
        : String(err)
      setError(detail || 'تعذر حفظ النتيجة')
    } finally {
      setSaving(false)
    }
  }, [currentPuzzle, attemptSaved, usedHint, attemptStarted])

  const applyOpponentReplies = useCallback((position: Chess, solutionIndex: number) => {
    let index = solutionIndex
    while (index < (currentPuzzle?.solution.length || 0)) {
      const uci = currentPuzzle!.solution[index]
      const move = position.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] || 'q'
      })
      if (!move) break
      index++
      if (position.turn() === (currentPuzzle!.sideToMove)) break
    }
    return { position, index }
  }, [currentPuzzle])

  const playMove = (from: string, to: string) => {
    if (!currentPuzzle || solved || showSolution || saving || movingPiece) return

    const position = new Chess(fen)
    const moving = position.get(from as never)
    if (!moving) return
    const movingCode = moving.color + moving.type
    let move

    try {
      move = position.move({ from, to, promotion: 'q' })
    } catch {
      return
    }

    if (!move) return

    const played = toUci(move)
    const expected = currentPuzzle.solution[solutionIndex]

    if (played !== expected) {
      setSelected(null)
      setMovingPiece({
        from,
        code: movingCode,
        dx: files.indexOf(to[0]) - files.indexOf(from[0]),
        dy: ranks.indexOf(to[1]) - ranks.indexOf(from[1])
      })
      setStatus('نقلة غير صحيحة. راقب الفكرة وحاول مرة أخرى.')
      window.setTimeout(() => setMovingPiece(null), 240)
      return
    }

    const next = applyOpponentReplies(position, solutionIndex + 1)
    setSolutionIndex(next.index)
    setSelected(null)

    setMovingPiece({
      from,
      code: movingCode,
      dx: files.indexOf(to[0]) - files.indexOf(from[0]),
      dy: ranks.indexOf(to[1]) - ranks.indexOf(from[1])
    })

    window.setTimeout(() => {
      setFen(next.position.fen())
      setMovingPiece(null)
    }, 240)

    if (next.index >= currentPuzzle.solution.length) {
      setSolved(true)
      setStatus('أحسنت! حل صحيح 🎉')
      void saveAttempt(true)
    } else {
      setStatus('نقلة ممتازة! أكمل الحل.')
    }
  }

  const clickSquare = (square: string) => {
    if (movingPiece || saving || solved || showSolution) return

    const piece = game.get(square as never)

    if (selected) {
      if (selected === square) {
        setSelected(null)
        return
      }

      if (piece && piece.color === game.turn()) {
        setSelected(square)
        return
      }

      playMove(selected, square)
      return
    }

    if (piece && piece.color === game.turn()) {
      setSelected(square)
    }
  }

  const nextPuzzle = () => {
    if (puzzleIndex + 1 >= filteredPuzzles.length) {
      void loadBatch()
      return
    }
    setPuzzleIndex(index => index + 1)
  }

  const revealHint = () => {
    if (!currentPuzzle) return
    setUsedHint(true)
    setShowHint(true)
    setStatus('فكّر في الفكرة التكتيكية قبل تحريك القطعة.')
  }

  const revealSolution = () => {
    if (!currentPuzzle) return
    setShowSolution(true)
    setUsedHint(true)
    setStatus(`الحل: ${currentPuzzle.solution.join('، ')}`)
    void saveAttempt(false)
  }

  const bestProgress = progress.slice(0, 4)

  return (
    <main className={`app training-screen ${trainingStarted ? 'training-started' : 'training-selecting'}`}>
      <header className="game-header">
        <button className="back-button" onClick={onBack}>‹</button>
        <div>
          <strong>SQUARE TRAINING</strong>
          <small>تدريب ذكي بالألغاز</small>
        </div>
        <span className="training-header-icon">♟</span>
      </header>

      <section className="training-content">
        <div className="training-heading">
          <span>♞</span>
          <h1>{trainingStarted ? (categories.find(item => item.id === category)?.name || 'التدريب') : 'اختار نوع التدريب'}</h1>
          <p>طوّر مهاراتك، لغزاً بعد لغز.</p>
        </div>

        {trainingStarted && <button className="training-category-back" onClick={() => setTrainingStarted(false)}>‹ جميع الأقسام</button>}
        <div className="training-categories">
          {categories.map(item => (
            <button
              key={item.id}
              className={category === item.id ? 'category-active' : ''}
              onClick={() => {
                setCategory(item.id)
                setTrainingStarted(true)
                setPuzzleIndex(0)
              }}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </div>

        {error && <div className="training-error">{error}</div>}

        {loading ? (
          <div className="training-loading">جارٍ تحميل الألغاز...</div>
        ) : currentPuzzle ? (
          <>
            <div className="puzzle-info">
              <div>
                <small>مستوى اللغز</small>
                <strong>{currentPuzzle.rating}</strong>
              </div>
              <div>
                <small>عدد المحاولات</small>
                <strong>{currentPuzzle.plays.toLocaleString()}</strong>
              </div>
              <div>
                <small>الألغاز المتاحة</small>
                <strong>{filteredPuzzles.length}</strong>
              </div>
            </div>

            <div className="puzzle-prompt">
              <strong>{isBlack ? 'الأسود يلعب' : 'الأبيض يلعب'}</strong>
              <p>{status}</p>
            </div>

            <div className="training-player">
              <div className="training-avatar">♟</div>
              <div>
                <strong>لغز تكتيكي</strong>
                <small>{currentPuzzle.themes.join(' · ')}</small>
              </div>
            </div>

            <div className="training-board">
              {ranks.split('').map(rank =>
                files.split('').map(file => {
                  const square = `${file}${rank}`
                  const piece = game.get(square as never)
                  const isLight = (files.indexOf(file) + Number(rank)) % 2 === 0
                  const isSelected = selected === square
                  const targetMoves = selected
                    ? game.moves({ square: selected as never, verbose: true })
                    : []
                  const isTarget = targetMoves.some(move => move.to === square)
                  const isCapture = targetMoves.some(
                    move => move.to === square && move.captured
                  )

                  return (
                    <button
                      key={square}
                      className={`square ${isLight ? 'light' : 'dark'} ${isSelected ? 'selected' : ''} ${isTarget ? 'legal-target' : ''}`}
                      onClick={() => clickSquare(square)}
                    >
                      {piece && movingPiece?.from !== square && <Piece code={`${piece.color}${piece.type}`} />}
                      {isTarget && <span className={isCapture ? 'capture-ring' : 'move-dot'} />}
                      {file === 'a' && <small className="rank-coordinate">{rank}</small>}
                      {rank === '1' && <small className="file-coordinate">{file}</small>}
                    </button>
                  )
                })
              )}
              {movingPiece && (
                <div
                  className="training-moving-piece"
                  style={{
                    left: `${files.indexOf(movingPiece.from[0]) * 12.5}%`,
                    top: `${ranks.indexOf(movingPiece.from[1]) * 12.5}%`,
                    '--move-x': `${movingPiece.dx * 100}%`,
                    '--move-y': `${movingPiece.dy * 100}%`
                  } as React.CSSProperties}
                >
                  <Piece code={movingPiece.code} />
                </div>
              )}
            </div>

            <div className="puzzle-actions">
              <button onClick={revealHint} disabled={solved}>تلميح</button>
              <button onClick={revealSolution} disabled={solved}>عرض الحل</button>
              <button onClick={nextPuzzle} disabled={saving}>اللغز التالي</button>
            </div>

            {showHint && (
              <div className="training-feedback">
                ابحث عن نقلة تفرض تهديداً مباشراً على الملك أو قطعة ثمينة.
              </div>
            )}

            {showSolution && (
              <div className="training-feedback">
                الحل: {currentPuzzle.solution.join(' → ')}
              </div>
            )}

            {solved && (
              <div className="training-success">
                أحسنت! تم حل اللغز بنجاح.
              </div>
            )}

            <div className="training-tags">
              {currentPuzzle.themes.map(theme => (
                <span key={theme}>{theme}</span>
              ))}
            </div>
          </>
        ) : (
          <div className="training-loading">
            لا توجد ألغاز في هذا القسم حالياً.
            <button onClick={loadBatch}>إعادة التحميل</button>
          </div>
        )}

        <section className="training-analytics">
          <h2>تقييم مهاراتك</h2>
          <p>تقييماتك المسجلة في كل مهارة.</p>
          {bestProgress.length ? bestProgress.map(item => (
            <div className="skill-row" key={item.skill_key}>
              <span>{item.skill_key}</span>
              <strong>{item.rating}</strong>
              <small>{item.attempts} محاولة</small>
            </div>
          )) : (
            <p>حل بعض الألغاز لتظهر تقييمات مهاراتك هنا.</p>
          )}
        </section>

        <p className="training-note">
          SQUARE CHESS · THINK DEEPER, PLAY BETTER
        </p>
      </section>

      <nav className="bottom-nav">
        <button onClick={onBack}>الرئيسية</button>
        <button className="active">التدريب</button>
      </nav>
    </main>
  )
}
