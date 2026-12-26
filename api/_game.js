import { randomBytes, randomUUID } from 'node:crypto'

export const MIN_PLAYERS = 5
export const MAX_PLAYERS = 10
// New codes have 3 letters; 5-letter codes are still accepted for existing games.
export const GAME_ID_LENGTH = 3
export const GAME_ID_RE = /^([a-z]{3}|[a-z]{5})$/

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
const ROLE_MAP = {
  5: ['liberal', 'liberal', 'liberal', 'fascist', 'hitler'],
  6: ['liberal', 'liberal', 'liberal', 'liberal', 'fascist', 'hitler'],
  7: ['liberal', 'liberal', 'liberal', 'liberal', 'fascist', 'fascist', 'hitler'],
  8: ['liberal', 'liberal', 'liberal', 'liberal', 'liberal', 'fascist', 'fascist', 'hitler'],
  9: ['liberal', 'liberal', 'liberal', 'liberal', 'liberal', 'fascist', 'fascist', 'fascist', 'hitler'],
  10: ['liberal', 'liberal', 'liberal', 'liberal', 'liberal', 'liberal', 'fascist', 'fascist', 'fascist', 'hitler'],
}

const shuffle = (items) => {
  const array = [...items]
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array
}

export const generateRoles = (count) => {
  const roles = ROLE_MAP[count]
  if (!roles) {
    return []
  }
  return shuffle(roles)
}

export const getParty = (role) => (role === 'liberal' ? 'liberal' : 'fascist')

export const normalizeName = (name) => name.trim().replace(/\s+/g, ' ')

export const nameKey = (name) => normalizeName(name).toLowerCase()

export const normalizeState = (state) => {
  const value = String(state || '').toLowerCase().trim()
  if (!value) {
    return ''
  }
  const underscored = value.replace(/[\s-]+/g, '_')
  if (underscored === 'adding_players' || underscored === 'add_players') {
    return 'add_players'
  }
  if (underscored === 'inactive') {
    return 'inactive'
  }
  if (underscored === 'active') {
    return 'active'
  }
  return underscored
}

export const canAddPlayers = (state) => {
  const normalized = normalizeState(state)
  return normalized === 'add_players' || normalized === 'inactive'
}

export const randomGameId = () => {
  const bytes = randomBytes(GAME_ID_LENGTH)
  let value = ''
  for (let i = 0; i < GAME_ID_LENGTH; i += 1) {
    value += LETTERS[bytes[i] % LETTERS.length]
  }
  return value
}

export const randomToken = () => randomBytes(16).toString('hex')

export const randomId = () => randomUUID()

export const buildRoleMessage = (playerName, players) => {
  const player = players.find((entry) => entry.name === playerName)
  if (!player || !player.role) {
    return 'Roles are not assigned yet.'
  }

  const totalPlayers = players.length
  const role = player.role
  const hitlerKnowsTeam = totalPlayers <= 6

  if (role === 'liberal' || (role === 'hitler' && !hitlerKnowsTeam)) {
    return `You are ${role}.`
  }

  const fascists = players.filter((entry) => entry.role && entry.role !== 'liberal')
  const others = fascists.filter((entry) => entry.name !== playerName)
  const list = others.map((entry) => `${entry.name} is ${entry.role}.`).join(' ')

  return `You are ${role}.${list ? ' ' + list : ''}`
}

export const resultEventId = (gameId, round) => `result:${gameId}:${round}`

export const isResultEvent = (event) => event.id.startsWith('result:')

// Serializes a round's winner and each player's party for storage in events.message.
export const buildResult = (round, winner, players) =>
  JSON.stringify({
    round,
    winner,
    parties: players.map((player) => [player.name, getParty(player.role)]),
  })

export const formatResult = ({ round, winner }) =>
  `Round ${round}: ${winner === 'liberal' ? 'Liberals' : 'Fascists'} won.`

// Tallies wins and losses per player, best record first. Includes players who left;
// a returning player is matched to their record by name.
export const buildRecords = (names, results) => {
  const records = new Map(
    names.map((name) => [nameKey(name), { name, wins: 0, losses: 0, left: false }])
  )

  for (const { winner, parties } of results) {
    for (const [name, party] of parties) {
      const key = nameKey(name)
      if (!records.has(key)) {
        records.set(key, { name, wins: 0, losses: 0, left: true })
      }
      records.get(key)[party === winner ? 'wins' : 'losses'] += 1
    }
  }

  return [...records.values()].sort((a, b) => b.wins - a.wins || a.losses - b.losses)
}
