import { sql } from '../../_db.js'
import { json, methodNotAllowed, readJson } from '../../_http.js'
import { GAME_ID_RE, canAddPlayers, nameKey } from '../../_game.js'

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
    const targetKey = nameKey(typeof body.targetName === 'string' ? body.targetName : '')

    const viewerRows = await sql`
      select id from players where game_id = ${gameId} and token = ${token}
    `
    if (!viewerRows.length) {
      return json(res, 403, { error: 'Player not found.' })
    }

    const games = await sql`select state from games where id = ${gameId}`
    if (!canAddPlayers(games[0]?.state)) {
      return json(res, 400, { error: 'Players can only be removed between rounds.' })
    }

    await sql`delete from players where game_id = ${gameId} and name_key = ${targetKey}`

    return json(res, 200, { removed: true })
  } catch (error) {
    console.error('Remove player failed', error)
    return json(res, 500, { error: 'Server error.' })
  }
}
