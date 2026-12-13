
const { Client } = require('pg')
const { Chess } = require('chess.js')

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
})

async function main() {
  await client.connect()

  const { rows } = await client.query(`
    SELECT puzzle_id, fen, moves, rating, rating_deviation,
           popularity, nb_plays, themes, game_url
    FROM public.training_puzzles_stage
    ORDER BY puzzle_id
  `)

  let imported = 0
  let skipped = 0

  for (const row of rows) {
    try {
      const position = new Chess(row.fen)
      const moves = row.moves.trim().split(/\s+/)

      if (moves.length < 2) {
        skipped++
        continue
      }

      const first = moves[0]
      const move = position.move({
        from: first.slice(0, 2),
        to: first.slice(2, 4),
        promotion: first[4] || 'q'
      })

      if (!move) {
        skipped++
        continue
      }

      const solution = moves.slice(1)

      for (const uci of solution) {
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
          throw new Error('Invalid UCI')
        }

        const result = position.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci[4] || 'q'
        })

        if (!result) throw new Error('Illegal solution move')
      }

      const solutionPosition = new Chess(row.fen)
      solutionPosition.move({
        from: first.slice(0, 2),
        to: first.slice(2, 4),
        promotion: first[4] || 'q'
      })

      await client.query(`
        INSERT INTO public.training_puzzles
          (puzzle_id, fen, moves, rating, rating_deviation,
           popularity, nb_plays, themes, game_url, is_active)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)
        ON CONFLICT (puzzle_id) DO NOTHING
      `, [
        row.puzzle_id,
        solutionPosition.fen(),
        solution,
        row.rating,
        row.rating_deviation,
        row.popularity,
        row.nb_plays || 0,
        row.themes ? row.themes.trim().split(/\s+/) : [],
        row.game_url
      ])

      imported++
    } catch (error) {
      skipped++
    }
  }

  console.log({ imported, skipped, total: rows.length })

  await client.end()
}

main().catch(error => {
  console.error(error)
  process.exit(1)
})
