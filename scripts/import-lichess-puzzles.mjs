import { Client } from 'pg'
import { Chess } from 'chess.js'
import { parse } from 'csv-parse'
import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'

const DATABASE_URL = process.env.DATABASE_URL
const PUZZLE_FILE = process.env.PUZZLE_FILE || 'lichess_db_puzzle.csv.zst'
const IMPORT_TARGET = Number(process.env.IMPORT_TARGET || 100000)
const BATCH_SIZE = 500

if (!DATABASE_URL) {
  throw new Error('DATABASE_URL is missing')
}

const client = new Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false }
})

function uciMove(position, uci) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
    throw new Error('Invalid UCI move')
  }

  const result = position.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4] || 'q'
  })

  if (!result) throw new Error('Illegal move')
}

function convertPuzzle(row) {
  const moves = row.Moves.trim().split(/\s+/)

  if (moves.length < 2) throw new Error('Too few moves')

  const position = new Chess(row.FEN)

  uciMove(position, moves[0])

  const puzzleFen = position.fen()
  const solution = moves.slice(1)

  for (const move of solution) {
    uciMove(position, move)
  }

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
    ON CONFLICT (puzzle_id) DO NOTHING
  `, values)

  return result.rowCount || 0
}

async function main() {
  await client.connect()

  console.log('Connected to Supabase')
  console.log(`Import target: ${IMPORT_TARGET}`)

  const decompressor = spawn('zstd', ['-dc', PUZZLE_FILE])
  const parser = parse({
    columns: true,
    bom: true,
    skip_empty_lines: true
  })

  let parsed = 0
  let imported = 0
  let skipped = 0
  let batch = []
  let stopping = false

  decompressor.on('error', error => {
    if (!stopping) console.error('Decompressor error:', error)
  })

  decompressor.stdout.pipe(parser)

  try {
    for await (const row of parser) {
      parsed++

      try {
        batch.push(convertPuzzle(row))
      } catch {
        skipped++
      }

      if (batch.length >= BATCH_SIZE) {
        imported += await insertBatch(batch)
        batch = []

        if (parsed % 10000 < BATCH_SIZE) {
          console.log({
            parsed,
            imported,
            skipped
          })
        }

        if (imported >= IMPORT_TARGET) {
          stopping = true
          break
        }
      }
    }

    if (batch.length && imported < IMPORT_TARGET) {
      imported += await insertBatch(batch)
    }
  } finally {
    stopping = true
    parser.destroy()
    decompressor.kill('SIGTERM')
    await client.end()
  }

  console.log('Import finished')
  console.log({ parsed, imported, skipped })
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
