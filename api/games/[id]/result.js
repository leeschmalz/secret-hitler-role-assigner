import { sql } from '../../_db.js'
import { json, methodNotAllowed, readJson } from '../../_http.js'
import { GAME_ID_RE, buildResult, resultEventId } from '../../_game.js'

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
    const { winner, round } = body

    if (!token) {
      return json(res, 400, { error: 'Missing player token.' })
    }

    if (winner !== 'liberal' && winner !== 'fascist') {
      return json(res, 400, { error: 'Select the winning team.' })
    }

    const viewerRows = await sql`
      select id from players where game_id = ${gameId} and token = ${token}
    `
    if (!viewerRows.length) {
      return json(res, 403, { error: 'Player not found.' })
    }

    const players = await sql`select name, role from players where game_id = ${gameId}`
    const games = await sql`select round from games where id = ${gameId}`
    if (!games.length) {
      return json(res, 404, { error: 'Game not found.' })
    }

    if (games[0].round < 1 || players.some((player) => !player.role)) {
      return json(res, 400, { error: 'Roles are not assigned yet.' })
    }

    if (games[0].round !== round) {
      return json(res, 409, { error: 'A new round has already started.' })
    }

    // One result per round; recording again replaces the winner.
    await sql`
      insert into events (id, game_id, message)
      values (${resultEventId(gameId, round)}, ${gameId}, ${buildResult(round, winner, players)})
      on conflict (id) do update set message = excluded.message
    `

    return json(res, 200, { round, winner })
  } catch (error) {
    console.error('Record result failed', error)
    return json(res, 500, { error: 'Server error.' })
  }
}
