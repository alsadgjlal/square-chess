
import { Client } from 'pg'
import { Chess } from 'chess.js'
import { parse } from 'csv-parse'
import { spawn } from 'node:child_process'

const DATABASE_URL = process.env.DATABASE_URL
const PUZZLE_FILE = process.env.PUZZLE_FILE || 'lichess_db_puzzle.csv.zst'
const IMPORT_TARGET = Number(process.env.IMPORT_TARGET || 100000)
const BATCH_SIZE = 500

if (!DATABASE_URL) throw new Error('DATABASE_URL is missing')

const client = new Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false }
})

function uciMove(position, uci) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
    throw new Error('Invalid UCI move')
  }

  position.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4] || 'q'
  })
}

function convertPuzzle(row) {
  const moves = row.Moves.trim().split(/\s+/)
  if (moves.length < 2) throw new Error('Too few moves')

  const position = new Chess(row.FEN)
  uciMove(position, moves[0])

  const puzzleFen = position.fen()
  const solution = moves.slice(1)

  for (const move of solution) uciMove(position, move)

  const dailyDate = row.DailyDate
    ? Date.parse(`${row.DailyDate}T00:00:00Z`)
    : null

  return [
    row.PuzzleId,
    puzzleFen,
    solution,
    Number(row.Rating),
    Number(row.RatingDeviation) || null,
    Number(row.Popularity) || null,
    Number(row.NbPlays) || 0,
    row.Themes ? row.Themes.trim().split(/\s+/) : [],
    row.GameUrl || null,
    row.OpeningTags ? row.OpeningTags.trim().split(/\s+/) : [],
    Number.isFinite(dailyDate) ? dailyDate : null,
    true
  ]
}

async function insertBatch(rows) {
  if (!rows.length) return 0

  const values = []
  const placeholders = rows.map((row, index) => {
    const offset = index * 12
    values.push(...row)

    return `(${Array.from(
      { length: 12 },
      (_, i) => `$${offset + i + 1}`
    ).join(',')})`
  })

  const result = await client.query(`
    INSERT INTO public.training_puzzles (
      puzzle_id, fen, moves, rating, rating_deviation,
      popularity, nb_plays, themes, game_url,
      opening_tags, daily_date_ms, is_active
    )
    VALUES ${placeholders.join(',')}
    ON CONFLICT (puzzle_id)
    DO UPDATE SET is_active = true
  `, values)

  return result.rowCount || 0
}

async function main() {
  await client.connect()

  const countResult = await client.query(`
    SELECT count(*)::int AS total
    FROM public.training_puzzles
    WHERE is_active = true
  `)

  const existing = countResult.rows[0].total
  const remaining = Math.max(0, IMPORT_TARGET - existing)

  console.log('Connected to Supabase')
  console.log({ existing, target: IMPORT_TARGET, remaining })

  if (remaining === 0) {
    console.log('Inventory already reached target.')
    await client.end()
    return
  }

  const decompressor = spawn('zstd', ['-dc', PUZZLE_FILE])
  const parser = parse({
    columns: true,
    bom: true,
    skip_empty_lines: true
  })

  const closePromise = new Promise((resolve, reject) => {
    decompressor.once('error', reject)
    decompressor.once('close', (code) => resolve(code))
  })

  decompressor.stdout.pipe(parser)

  let parsed = 0
  let imported = 0
  let skipped = 0
  let batch = []

  try {
    for await (const row of parser) {
      parsed++

      if (imported >= remaining) continue

      try {
        batch.push(convertPuzzle(row))
      } catch {
        skipped++
      }

      const capacity = Math.min(BATCH_SIZE, remaining - imported)

      if (batch.length >= capacity) {
        imported += await insertBatch(batch)
        batch = []

        if (parsed % 10000 < BATCH_SIZE) {
          console.log({ parsed, imported, skipped })
        }
      }
    }

    if (batch.length && imported < remaining) {
      imported += await insertBatch(batch)
    }

    const exitCode = await closePromise
    if (exitCode !== 0) {
      throw new Error(`zstd exited with code ${exitCode}`)
    }
  } finally {
    parser.destroy()

    if (decompressor.exitCode === null) {
      decompressor.kill('SIGTERM')
    }

    await client.end()
  }

  console.log('Import finished')
  console.log({ parsed, imported, skipped })
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
