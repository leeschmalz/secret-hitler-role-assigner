import { json } from '../_http.js'
import addPlayers from './_add-players.js'
import allRoles from './_all-roles.js'
import status from './_status.js'

const HANDLERS = { 'add-players': addPlayers, 'all-roles': allRoles, status }

// Serves every dev endpoint from one function to stay within Vercel's 12-function limit.
export default async function handler(req, res) {
  const action = String(req.query.action || '')
  if (!Object.hasOwn(HANDLERS, action)) {
    return json(res, 404, { error: 'Not found.' })
  }
  return HANDLERS[action](req, res)
}
