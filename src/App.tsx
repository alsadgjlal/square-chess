import { useState } from 'react'
import PlayerProfile from './PlayerProfile'
import Training from './Training'
import { Chess } from 'chess.js'
import './index.css'

const files = 'abcdefgh'

const promotionPieces = [
  { type: 'q', name: 'وزير', symbol: '♕' },
  { type: 'r', name: 'قلعة', symbol: '♖' },
  { type: 'b', name: 'فيل', symbol: '♗' },
  { type: 'n', name: 'حصان', symbol: '♘' }
]

function Piece({ code }: { code: string }) {
  const imageCode = code[0] + code[1].toUpperCase()
  return (
    <img
      className="piece-svg"
      src={`/pieces/cburnett/${imageCode}.svg`}
      alt={code}
      draggable={false}
    />
  )
}

export default function App() {
  const [screen, setScreen] = useState<'home' | 'game' | 'account' | 'training'>('home')
  const [fen, setFen] = useState(new Chess().fen())
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('اختار قطعة وحرّكها')
  const [promotion, setPromotion] = useState<{from: string, to: string} | null>(null)

  const game = new Chess(fen)
  const board = game.board()
  const legalMoves = selected
    ? game.moves({ square: selected as any, verbose: true })
    : []
  const targets = legalMoves.map(move => move.to)

  function clickSquare(square: string) {
    if (promotion) return

    const piece = game.get(square as any)

    if (selected === square) {
      setSelected(null)
      return
    }

    if (piece && piece.color === game.turn()) {
      setSelected(square)
      setMessage('اختار مربعاً من النقاط الخضراء')
      return
    }

    if (!selected) return

    const movingPiece = game.get(selected as any)
    const isPromotion =
      movingPiece?.type === 'p' &&
      ((movingPiece.color === 'w' && square[1] === '8') ||
       (movingPiece.color === 'b' && square[1] === '1'))

    if (isPromotion && targets.includes(square as any)) {
      setPromotion({ from: selected, to: square })
      setMessage('اختار القطعة التي تريد الترقية إليها')
      return
    }

    try {
      game.move({ from: selected, to: square })
      setFen(game.fen())
      setSelected(null)
      setMessage(
        game.isCheckmate() ? 'كش مات!' :
        game.isDraw() ? 'تعادل!' :
        game.isCheck() ? 'كش!' : 'نقلة ناجحة'
      )
    } catch {
      setMessage('النقلة غير قانونية')
      setSelected(null)
    }
  }

  function choosePromotion(type: string) {
    if (!promotion) return

    try {
      const nextGame = new Chess(fen)
      nextGame.move({
        from: promotion.from,
        to: promotion.to,
        promotion: type
      })

      setFen(nextGame.fen())
      setSelected(null)
      setPromotion(null)
      setMessage(
        nextGame.isCheckmate() ? 'كش مات!' :
        nextGame.isDraw() ? 'تعادل!' :
        nextGame.isCheck() ? 'كش!' : 'تمت ترقية البيدق بنجاح!'
      )
    } catch {
      setMessage('حصل خطأ في الترقية')
      setPromotion(null)
    }
  }

  function restart() {
    const fresh = new Chess()
    setFen(fresh.fen())
    setSelected(null)
    setPromotion(null)
    setMessage('بدأت مباراة جديدة')
  }

  if (screen === 'account') return <PlayerProfile onBack={() => setScreen('home')} />
  if (screen === 'training') return <Training onBack={() => setScreen('home')} />

  if (screen === 'home') {
    return (
      <main className="app home-screen">
        <header className="home-header">
          <div>
            <div className="logo">SQUARE<span>.</span></div>
            <div className="tagline">PLAY. THINK. WIN.</div>
          </div>
          <div className="online-label">
            <span className="online-dot"></span>
            عالم الشطرنج
          </div>
        </header>

        <section className="welcome">
          <div className="welcome-label">مرحباً بك في SQUARE</div>
          <h1>فكّر بذكاء.<br /><span>والعب بثقة.</span></h1>
          <p>مساحتك للشطرنج. كل نقلة عندها حكاية، وكل مباراة فرصة جديدة.</p>
          <button className="main-play" onClick={() => setScreen('game')}>
            <span>♟</span>
            ابدأ اللعب الآن
            <span className="play-arrow">←</span>
          </button>
          <div className="hero-note">ابدأ مباراة محلية على نفس الجهاز</div>
        </section>

        <section className="section-heading">
          <div>
            <h2>اكتشف SQUARE</h2>
            <p>كل ما تحتاجه لتطوير لعبك</p>
          </div>
          <span className="section-mark">01 / 04</span>
        </section>

        <section className="feature-grid">
          <button className="feature-card featured" onClick={() => setScreen('game')}>
            <div className="feature-icon">♟</div>
            <div className="feature-tag">متاح الآن</div>
            <h3>العب الشطرنج</h3>
            <p>ابدأ مباراة جديدة وجرّب مهاراتك.</p>
            <span className="feature-link">العب الآن ←</span>
          </button>

          <div className="feature-card">
            <div className="feature-icon">♞</div>
            <div className="feature-tag coming">قريباً</div>
            <h3>العب مع صديق</h3>
            <p>تحدَّ أصدقاءك في مباريات ممتعة.</p>
            <span className="feature-link muted">قريباً</span>
          </div>

          <div className="feature-card">
            <div className="feature-icon">♜</div>
            <div className="feature-tag">قريباً</div>
            <h3>التدريب</h3>
            <p>طوّر تفكيرك وتعلّم تكتيكات جديدة.</p>
            <span className="feature-link">ابدأ التدريب ←</span>
          </div>

          <div className="feature-card">
            <div className="feature-icon">♛</div>
            <div className="feature-tag coming">قريباً</div>
            <h3>البطولات</h3>
            <p>نافس لاعبين واصنع اسمك.</p>
            <span className="feature-link muted">قريباً</span>
          </div>
        </section>

        <section className="home-bottom">
          <div className="bottom-symbol">S.</div>
          <div>
            <strong>YOUR NEXT MOVE MATTERS.</strong>
            <p>الشطرنج أكثر من مجرد لعبة.</p>
          </div>
        </section>

        <nav className="bottom-nav">
          <button className="nav-item active" onClick={() => setScreen("home")}><span>⌂</span><small>الرئيسية</small></button>
          <button className="nav-item" onClick={() => setScreen("game")}><span>♟</span><small>اللعب</small></button>
          <button className="nav-item" onClick={() => setScreen("training")}><span>♞</span><small>التدريب</small></button>
          <div className="nav-item disabled"><span>♜</span><small>البطولات</small></div>
          <button className="nav-item" onClick={() => setScreen("account")}><span>♙</span><small>حسابي</small></button>
        </nav>
        <footer>SQUARE CHESS · VERSION 1.0</footer>
      </main>
    )
  }

  return (
    <main className="app">
      <header className="game-header">
        <button className="back-home" onClick={() => setScreen('home')}>← الرئيسية</button>
        <div>
          <div className="logo">SQUARE<span>.</span></div>
          <div className="tagline">PLAY. THINK. WIN.</div>
        </div>
      </header>

      <section className="game">
        <div className="status">{message}</div>

        {promotion && (
          <div className="promotion-panel">
            <div className="promotion-title">ترقية البيدق — اختار قطعتك</div>
            <div className="promotion-options">
              {promotionPieces.map(item => (
                <button
                  key={item.type}
                  className="promotion-option"
                  onClick={() => choosePromotion(item.type)}
                >
                  <span>{item.symbol}</span>
                  <small>{item.name}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="board">
          {board.map((row, r) =>
            row.map((piece, c) => {
              const square = files[c] + (8-r)
              const light = (r+c)%2 === 0
              const isTarget = targets.includes(square as any)

              return (
                <button
                  key={square}
                  className={`square ${light ? 'light' : 'dark'} ${selected === square ? 'selected' : ''} ${isTarget && piece ? 'capture-target' : ''}`}
                  onClick={() => clickSquare(square)}
                >
                  {piece && (
                    <span className={piece.color === 'w' ? 'white-piece' : 'black-piece'}>
                      <Piece code={piece.color + piece.type} />
                    </span>
                  )}
                  {isTarget && !piece && <em className="move-dot" />}
                  {c === 0 && <small>{8-r}</small>}
                  {r === 7 && <i>{files[c]}</i>}
                </button>
              )
            })
          )}
        </div>

        <button className="restart" onClick={restart}>مباراة جديدة</button>
      </section>

      <nav className="bottom-nav">
        <button className="nav-item" onClick={() => setScreen("home")}><span>⌂</span><small>الرئيسية</small></button>
        <button className="nav-item active" onClick={() => setScreen("game")}><span>♟</span><small>اللعب</small></button>
        <button className="nav-item" onClick={() => setScreen("training")}><span>♞</span><small>التدريب</small></button>
        <div className="nav-item disabled"><span>♜</span><small>البطولات</small></div>
        <button className="nav-item" onClick={() => setScreen("account")}><span>♙</span><small>حسابي</small></button>
      </nav>
      <footer>SQUARE CHESS · YOUR NEXT MOVE MATTERS</footer>
    </main>
  )
}
