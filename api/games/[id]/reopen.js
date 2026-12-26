import { sql } from '../../_db.js'
import { json, methodNotAllowed, readJson } from '../../_http.js'
import { GAME_ID_RE } from '../../_game.js'

// Ends the current round and returns the game to the lobby so players can change.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST'])
  }

  const gameId = String(req.query.id || '').toLowerCase()
  if (!GAME_ID_RE.test(gameId)) {
    return json(res, 400, { error: 'Invalid game id.' })
  }

  try {
    const body = await readJson(req)
    const token = typeof body.token === 'string' ? body.token : ''

    const viewerRows = await sql`
      select id from players where game_id = ${gameId} and token = ${token}
    `
    if (!viewerRows.length) {
      return json(res, 403, { error: 'Player not found.' })
    }

    const games = await sql`select state, round from games where id = ${gameId}`
    if (games[0]?.state !== 'active' || games[0].round !== body.round) {
      return json(res, 409, { error: 'The game has already moved on.' })
    }

    await sql.transaction([
      sql`update games set state = 'add_players', updated_at = now() where id = ${gameId}`,
      sql`update players set role = '', updated_at = now() where game_id = ${gameId}`,
    ])

    return json(res, 200, { state: 'add_players' })
  } catch (error) {
    console.error('Reopen game failed', error)
    return json(res, 500, { error: 'Server error.' })
  }
}
