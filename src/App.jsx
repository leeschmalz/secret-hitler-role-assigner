import { useEffect, useMemo, useRef, useState } from 'react'
import DevPanel from './DevPanel'

const MIN_PLAYERS = 5
const MAX_PLAYERS = 10
const GAME_ID_RE = /^[a-z]{3}$/
const POLL_INTERVAL = 2500

// Web Audio API ding sound generator
const playDing = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return

    const ctx = new AudioContext()
    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    oscillator.frequency.setValueAtTime(880, ctx.currentTime) // A5 note
    oscillator.frequency.setValueAtTime(1100, ctx.currentTime + 0.1) // Higher pitch
    oscillator.type = 'sine'

    gainNode.gain.setValueAtTime(0.3, ctx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5)

    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + 0.5)

    // Clean up after sound finishes
    setTimeout(() => ctx.close(), 600)
  } catch (error) {
    // Audio not supported or blocked
    console.warn('Could not play notification sound', error)
  }
}

const request = async (path, options = {}) => {
  const shouldLog = (() => {
    if (typeof window === 'undefined') {
      return false
    }
    if (import.meta?.env?.DEV) {
      return true
    }
    let storageDebug = false
    try {
      storageDebug = window.localStorage.getItem('shra:debug') === 'true'
    } catch (error) {
      storageDebug = false
    }
    return storageDebug || new URLSearchParams(window.location.search).has('debug')
  })()
  if (shouldLog) {
    console.info('[api] request', {
      path,
      method: options.method || 'GET',
    })
  }

  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })

  let payload = {}
  try {
    payload = await response.json()
  } catch (error) {
    payload = {}
  }

  if (shouldLog) {
    console.info('[api] response', {
      path,
      status: response.status,
      ok: response.ok,
      payload,
    })
  }

  if (!response.ok) {
    if (shouldLog) {
      console.error('[api] error', { path, status: response.status, payload })
    }
    throw new Error(payload.error || 'Request failed.')
  }

  return payload
}

const useRoute = () => {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const handlePop = () => setPath(window.location.pathname)
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [])

  const navigate = (to) => {
    window.history.pushState({}, '', to)
    setPath(to)
  }

  return { path, navigate }
}

const normalizeGame = (data) => {
  if (!data || typeof data !== 'object') {
    return null
  }

  const players = Array.isArray(data.players) ? data.players : []
  const events = Array.isArray(data.events) ? data.events : []
  const records = Array.isArray(data.records) ? data.records : []
  const playerCount = Number.isFinite(data.playerCount) ? data.playerCount : players.length

  return {
    ...data,
    players,
    events,
    records,
    playerCount,
  }
}

const getStoredPlayer = (gameId) => {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(`shra:${gameId}`)
    return raw ? JSON.parse(raw) : null
  } catch (error) {
    return null
  }
}

const setStoredPlayer = (gameId, player) => {
  if (typeof window === 'undefined') {
    return
  }
  window.localStorage.setItem(`shra:${gameId}`, JSON.stringify(player))
}

const clearStoredPlayer = (gameId) => {
  if (typeof window === 'undefined') {
    return
  }
  window.localStorage.removeItem(`shra:${gameId}`)
}

const TEAM_NAMES = { liberal: 'Liberals', fascist: 'Fascists' }

const Dialog = ({ title, body, confirmLabel, danger, onConfirm, onClose }) => {
  const ref = useRef(null)

  useEffect(() => {
    const element = ref.current
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className="dialog-content">
        <h2 id="dialog-title">{title}</h2>
        {body ? <p>{body}</p> : null}
        <div className="dialog-actions">
          <button className="btn secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            className={`btn ${danger ? 'danger' : ''}`}
            type="button"
            onClick={() => {
              onClose()
              onConfirm()
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

const Header = ({ gameId, detail, navigate }) => (
  <header className="header">
    <button className="link" type="button" onClick={() => navigate('/')}>
      Home
    </button>
    <h1 className="code">{gameId}</h1>
    <span className="header-detail">{detail}</span>
  </header>
)

const PlayerList = ({ players, playerName, onRemove }) => (
  <section className="card">
    <h2>Players ({players.length})</h2>
    <ul className="list">
      {players.map((name) => (
        <li key={name}>
          <span className="name">
            {name}
            {name === playerName ? <span className="muted"> (you)</span> : null}
          </span>
          {onRemove ? (
            <button
              className="link"
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => onRemove(name)}
            >
              Remove
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  </section>
)

const Standings = ({ title = 'Standings', records, playerName }) =>
  records.length ? (
    <section className="card">
      <h2>{title}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Wins</th>
            <th scope="col">Losses</th>
          </tr>
        </thead>
        <tbody>
          {records.map(({ name, wins, losses, left }) => (
            <tr key={name} className={name === playerName ? 'you' : ''}>
              <td>
                {name}
                {left ? <span className="muted"> (left)</span> : null}
              </td>
              <td>{wins}</td>
              <td>{losses}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  ) : null

// Splits a reveal message into the player's own role and their known teammates.
const parseRole = (message) => {
  const [, role = '', rest = ''] = message.match(/^You are (liberal|fascist|hitler)\.(.*)$/) || []
  const teammates = [...rest.matchAll(/ (.+?) is (fascist|hitler)\./g)].map(([, name, team]) => ({
    name,
    role: team,
  }))
  return { role, teammates }
}

const RoleCard = ({ message, visible, onToggle }) => {
  const { role, teammates } = parseRole(message)

  return (
    <section className={`card role ${visible ? role : ''}`}>
      <h2>Your role</h2>
      <div className="role-body" aria-live="polite">
        {visible ? (
          <>
            <p className="role-name">{role || message || 'Loading…'}</p>
            {teammates.length ? (
              <ul className="teammates">
                {teammates.map((mate) => (
                  <li key={mate.name}>
                    {mate.name}: <span className="capitalize">{mate.role}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <p className="role-name">Hidden</p>
        )}
      </div>
      <button className="btn secondary" type="button" onClick={onToggle}>
        {visible ? 'Hide role' : 'Show role'}
      </button>
    </section>
  )
}

const Home = ({ navigate }) => {
  const [gameId, setGameId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleCreate = async () => {
    setBusy(true)
    setError('')
    try {
      const data = await request('/api/games', { method: 'POST' })
      // Drop any saved player from an earlier game that used the same code
      clearStoredPlayer(data.id)
      navigate(`/g/${data.id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleJoin = (event) => {
    event.preventDefault()
    const cleaned = gameId.trim().toLowerCase()
    if (!GAME_ID_RE.test(cleaned)) {
      setError('Enter a 3-letter game code.')
      return
    }
    navigate(`/g/${cleaned}`)
  }

  return (
    <main className="app home">
      <h1>Secret Hitler</h1>

      <section className="card stack">
        <button className="btn" type="button" onClick={handleCreate} disabled={busy}>
          {busy ? 'Creating…' : 'Create game'}
        </button>
        <div className="divider">or</div>
        <form className="stack" onSubmit={handleJoin}>
          <label htmlFor="game-code">Game code</label>
          <input
            id="game-code"
            className="code-input"
            type="text"
            value={gameId}
            onChange={(event) => setGameId(event.target.value)}
            maxLength={3}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <button className="btn secondary" type="submit">
            Join game
          </button>
        </form>
        {error ? <p className="notice" role="alert">{error}</p> : null}
      </section>
    </main>
  )
}

const Game = ({ gameId, navigate }) => {
  const [game, setGame] = useState(null)
  const [player, setPlayer] = useState(() => getStoredPlayer(gameId))
  const [nameInput, setNameInput] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState('')
  const [revealMessage, setRevealMessage] = useState('')
  const [lastRevealRound, setLastRevealRound] = useState(0)
  const [viewTarget, setViewTarget] = useState('')
  const [viewResult, setViewResult] = useState(null)
  const [justJoined, setJustJoined] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [roleVisible, setRoleVisible] = useState(false)
  const seenEventIds = useRef(new Set())
  const initialLoadDone = useRef(false)

  useEffect(() => {
    setPlayer(getStoredPlayer(gameId))
    setNameInput('')
    setRevealMessage('')
    setLastRevealRound(0)
    setViewResult(null)
    setNotice('')
    setError('')
    setLoading(true)
    setJustJoined(false)
    setDialog(null)
    setRoleVisible(false)
    seenEventIds.current = new Set()
    initialLoadDone.current = false
  }, [gameId])

  // Hide the role and close any open dialog when the round or game state changes
  useEffect(() => {
    setDialog(null)
    setRoleVisible(false)
  }, [gameId, game?.round, game?.state])

  // Play ding sound when party membership is viewed
  useEffect(() => {
    if (!game?.events?.length) return

    // Don't play sounds on initial load
    if (!initialLoadDone.current) {
      game.events.forEach((event) => seenEventIds.current.add(event.id))
      initialLoadDone.current = true
      return
    }

    // Check for new "party membership was viewed" events
    for (const event of game.events) {
      if (seenEventIds.current.has(event.id)) continue
      seenEventIds.current.add(event.id)

      if (event.message?.includes('party membership was viewed')) {
        playDing()
        break // Only play once per update
      }
    }
  }, [game?.events])

  useEffect(() => {
    let active = true

    const loadGame = async (initial = false) => {
      if (initial) {
        setLoading(true)
      }
      try {
        const data = await request(`/api/games/${gameId}`)
        if (active) {
          const nextGame = normalizeGame(data)
          if (!nextGame) {
            setError('Invalid game data.')
            return
          }
          setGame(nextGame)
          setError('')
        }
      } catch (err) {
        if (active) {
          setError(err.message)
        }
      } finally {
        if (active && initial) {
          setLoading(false)
        }
      }
    }

    loadGame(true)
    const interval = setInterval(() => loadGame(false), POLL_INTERVAL)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [gameId])

  const refreshGame = async () => {
    const data = await request(`/api/games/${gameId}`)
    const nextGame = normalizeGame(data)
    if (!nextGame) {
      throw new Error('Invalid game data.')
    }
    setGame(nextGame)
  }

  // Get other players (exclude self) for party investigation
  const otherPlayers = useMemo(() => {
    if (!game?.players?.length || !player?.name) return []
    return game.players.filter((p) => p.toLowerCase() !== player.name.toLowerCase())
  }, [game?.players, player?.name])

  useEffect(() => {
    if (!otherPlayers.length) {
      setViewTarget('')
      return
    }

    if (!otherPlayers.includes(viewTarget)) {
      setViewTarget(otherPlayers[0])
    }
  }, [otherPlayers, viewTarget])

  useEffect(() => {
    // Don't check immediately after joining (race condition with game refresh)
    if (justJoined) {
      return
    }

    // Don't check if we don't have valid data
    if (!player || !game?.players || loading) {
      return
    }

    // Don't clear player if game has no players yet (could be stale data)
    if (game.players.length === 0) {
      return
    }

    const stillInGame = game.players.some(
      (playerName) => playerName.toLowerCase() === player.name.toLowerCase()
    )
    if (!stillInGame) {
      clearStoredPlayer(gameId)
      setPlayer(null)
      setNotice('You were removed from the game. Join again to participate.')
      setRevealMessage('')
      setViewResult(null)
      setLastRevealRound(0)
    }
  }, [game, player, gameId, justJoined, loading])

  const rolesReady = Boolean(game?.rolesAssigned)
  const canAddPlayers = useMemo(() => {
    if (!game) {
      return false
    }
    return game.state === 'add_players' || game.state === 'inactive'
  }, [game])

  const canStart = useMemo(() => {
    if (!game) {
      return false
    }
    return (
      canAddPlayers &&
      game.playerCount >= MIN_PLAYERS &&
      game.playerCount <= MAX_PLAYERS
    )
  }, [game, canAddPlayers])

  const playersNeeded = useMemo(() => {
    if (!game) return MIN_PLAYERS
    return Math.max(MIN_PLAYERS - game.playerCount, 0)
  }, [game])

  useEffect(() => {
    if (!player?.token) {
      return
    }

    const round = game?.round ?? 0

    if (round === 0) {
      setRevealMessage('')
      setViewResult(null)
      setLastRevealRound(0)
      return
    }

    if (round === lastRevealRound) {
      return
    }

    let active = true
    setRevealMessage('')
    setViewResult(null)

    const reveal = async () => {
      try {
        const data = await request(`/api/games/${gameId}/reveal`, {
          method: 'POST',
          body: JSON.stringify({ token: player.token }),
        })
        if (active) {
          setRevealMessage(data.message)
          setLastRevealRound(round)
        }
      } catch (err) {
        if (active) {
          setNotice(err.message)
        }
      }
    }

    reveal()
    return () => {
      active = false
    }
  }, [gameId, game?.round, lastRevealRound, player?.token])

  const handleJoin = async (event) => {
    event.preventDefault()
    if (!game) {
      return
    }

    if (!canAddPlayers) {
      setNotice('Round in progress. Ask a player to tap Change players.')
      return
    }

    const name = nameInput.trim()
    if (!name) {
      setNotice('Enter your name to join.')
      return
    }

    setBusyAction('join')
    setNotice('')
    try {
      const data = await request(`/api/games/${gameId}/join`, {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      const nextPlayer = { name: data.name, token: data.token }
      setJustJoined(true)
      setPlayer(nextPlayer)
      setStoredPlayer(gameId, nextPlayer)
      setNameInput('')
      await refreshGame()
      // Clear the justJoined flag after game data is refreshed
      setJustJoined(false)
    } catch (err) {
      setNotice(err.message)
      setJustJoined(false)
    } finally {
      setBusyAction('')
    }
  }

  const runAction = async (action, fn) => {
    setBusyAction(action)
    setNotice('')
    setError('')
    try {
      await fn()
      await refreshGame()
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusyAction('')
    }
  }

  const startGame = () =>
    runAction('start', async () => {
      if (!player?.token) {
        throw new Error('Join the game to start it.')
      }
      await request(`/api/games/${gameId}/start`, { method: 'POST' })
    })

  const assignRoles = () =>
    runAction('assign', async () => {
      if (!player?.token) {
        throw new Error('Join the game to assign roles.')
      }
      setRevealMessage('')
      setViewResult(null)
      await request(`/api/games/${gameId}/assign`, { method: 'POST' })
    })

  const viewParty = () =>
    runAction('view', async () => {
      if (!player?.token) {
        throw new Error('Join the game to view party membership.')
      }
      const data = await request(`/api/games/${gameId}/view-party`, {
        method: 'POST',
        body: JSON.stringify({ token: player.token, targetName: viewTarget }),
      })
      setViewResult(data)
    })

  const changePlayers = () =>
    runAction('reopen', () =>
      request(`/api/games/${gameId}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ token: player.token, round: game.round }),
      })
    )

  const removePlayer = (targetName) =>
    runAction('remove', async () => {
      await request(`/api/games/${gameId}/remove`, {
        method: 'POST',
        body: JSON.stringify({ token: player.token, targetName }),
      })
      if (targetName === player.name) {
        clearStoredPlayer(gameId)
        setPlayer(null)
      }
    })

  const recordWinner = (winner) =>
    runAction('result', async () => {
      await request(`/api/games/${gameId}/result`, {
        method: 'POST',
        body: JSON.stringify({ token: player.token, winner, round: game.round }),
      })
    })

  const endGame = async () => {
    setBusyAction('end')
    setNotice('')
    setError('')
    try {
      await request(`/api/games/${gameId}/end`, { method: 'POST' })
      clearStoredPlayer(gameId)
      if (game?.records.length) {
        setError('Game not found.')
      } else {
        navigate('/')
      }
    } catch (err) {
      setNotice(err.message)
      setBusyAction('')
    }
  }

  if (loading) {
    return (
      <main className="app">
        <p className="muted">Loading…</p>
      </main>
    )
  }

  const noticeMessage = notice ? <p className="notice" role="alert">{notice}</p> : null

  // Game was ended - keep the final standings on screen
  if (error === 'Game not found.' && game?.id === gameId && game.records.length) {
    return (
      <main className="app">
        <Header gameId={gameId} navigate={navigate} />
        <Standings title="Final standings" records={game.records} playerName={player?.name} />
      </main>
    )
  }

  if (error) {
    return (
      <main className="app">
        <p className="notice" role="alert">{error}</p>
        <button className="btn" type="button" onClick={() => navigate('/')}>
          Home
        </button>
      </main>
    )
  }

  if (!game) {
    return null
  }

  // Not joined yet
  if (!player) {
    const full = game.playerCount >= MAX_PLAYERS
    const blocked = !canAddPlayers
      ? 'Round in progress. Ask a player to tap Change players.'
      : full
        ? 'Game is full.'
        : ''

    return (
      <main className="app">
        <Header gameId={gameId} navigate={navigate} />
        <section className="card">
          <form className="stack" onSubmit={handleJoin}>
            <label htmlFor="player-name">Your name</label>
            <input
              id="player-name"
              type="text"
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              maxLength={24}
              autoComplete="given-name"
              disabled={Boolean(blocked)}
            />
            <button
              className="btn"
              type="submit"
              disabled={busyAction === 'join' || Boolean(blocked)}
            >
              {busyAction === 'join' ? 'Joining…' : 'Join game'}
            </button>
          </form>
          {blocked ? <p className="notice">{blocked}</p> : noticeMessage}
        </section>
        {game.players.length ? <PlayerList players={game.players} /> : null}
        <Standings records={game.records} />
      </main>
    )
  }

  const uncounted = game.roundWinner
    ? ''
    : `Round ${game.round} has no winner recorded and won't count.`

  const dialogElement = dialog ? <Dialog {...dialog} onClose={() => setDialog(null)} /> : null

  const confirmEnd = () =>
    setDialog({
      title: 'End game?',
      body: `This deletes the game for everyone. ${rolesReady ? uncounted : ''}`.trim(),
      confirmLabel: 'End game',
      danger: true,
      onConfirm: endGame,
    })

  // Lobby
  if (canAddPlayers) {
    return (
      <main className="app">
        <Header gameId={gameId} navigate={navigate} />
        {noticeMessage}
        <PlayerList
          players={game.players}
          playerName={player.name}
          onRemove={(name) =>
            setDialog({
              title: `Remove ${name}?`,
              confirmLabel: 'Remove',
              danger: true,
              onConfirm: () => removePlayer(name),
            })
          }
        />
        <button
          className="btn"
          type="button"
          onClick={startGame}
          disabled={!canStart || busyAction === 'start'}
        >
          {playersNeeded > 0
            ? `Waiting for ${playersNeeded} more`
            : busyAction === 'start'
              ? 'Starting…'
              : 'Start game'}
        </button>
        <Standings records={game.records} playerName={player.name} />
        {dialogElement}
      </main>
    )
  }

  // Started, roles not assigned yet
  if (!rolesReady) {
    return (
      <main className="app">
        <Header gameId={gameId} navigate={navigate} />
        {noticeMessage}
        <button
          className="btn"
          type="button"
          onClick={assignRoles}
          disabled={busyAction === 'assign'}
        >
          {busyAction === 'assign' ? 'Assigning…' : 'Assign roles'}
        </button>
        <PlayerList players={game.players} playerName={player.name} />
        <Standings records={game.records} playerName={player.name} />
        <div className="actions">
          <button
            className="btn secondary"
            type="button"
            onClick={changePlayers}
            disabled={busyAction === 'reopen'}
          >
            Change players
          </button>
          <button className="btn danger-outline" type="button" onClick={confirmEnd}>
            End game
          </button>
        </div>
        {dialogElement}
      </main>
    )
  }

  // Round in progress
  const investigations = getInvestigations(game.events)

  return (
    <main className="app">
      <Header gameId={gameId} detail={`Round ${game.round}`} navigate={navigate} />
      {noticeMessage}

      <RoleCard
        message={revealMessage}
        visible={roleVisible}
        onToggle={() => setRoleVisible(!roleVisible)}
      />

      <section className="card">
        <h2>Players ({game.playerCount})</h2>
        <p>{game.players.join(', ')}</p>
        <p className="muted">{getRoleDistribution(game.playerCount)}</p>
      </section>

      <section className="card">
        <h2 id="investigate-label">Investigate party</h2>
        <div className="row">
          <select
            aria-labelledby="investigate-label"
            value={viewTarget}
            onChange={(event) => {
              setViewTarget(event.target.value)
              setViewResult(null)
            }}
          >
            {otherPlayers.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            className="btn secondary"
            type="button"
            onClick={() =>
              setDialog({
                title: `View ${viewTarget}'s party?`,
                body: 'Everyone will be notified.',
                confirmLabel: 'View',
                onConfirm: viewParty,
              })
            }
            disabled={!viewTarget || busyAction === 'view'}
          >
            View
          </button>
        </div>
        {viewResult ? (
          <p className={`result ${viewResult.party}`} role="status">
            {viewResult.name}: <span className="capitalize">{viewResult.party}</span>
          </p>
        ) : null}
        {investigations.map((event) => (
          <p key={event.id} className="muted">
            {event.message}
          </p>
        ))}
      </section>

      <section className="card">
        <h2>Round winner</h2>
        <div className="segmented" role="group" aria-label="Round winner">
          {Object.entries(TEAM_NAMES).map(([team, label]) => (
            <button
              key={team}
              className={team}
              type="button"
              aria-pressed={game.roundWinner === team}
              disabled={busyAction === 'result'}
              onClick={() =>
                game.roundWinner !== team &&
                setDialog({
                  title: `${label} won round ${game.round}?`,
                  body: 'This reveals teams in the standings.',
                  confirmLabel: 'Confirm',
                  onConfirm: () => recordWinner(team),
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <Standings records={game.records} playerName={player.name} />

      <div className="actions">
        <button
          className="btn wide"
          type="button"
          disabled={busyAction === 'assign'}
          onClick={() =>
            setDialog({
              title: 'Start a new round?',
              body: uncounted,
              confirmLabel: 'New round',
              onConfirm: assignRoles,
            })
          }
        >
          {busyAction === 'assign' ? 'Assigning…' : 'New round'}
        </button>
        <button
          className="btn secondary"
          type="button"
          disabled={busyAction === 'reopen'}
          onClick={() =>
            setDialog({
              title: 'Change players?',
              body: `This ends the round. ${uncounted}`.trim(),
              confirmLabel: 'End round',
              onConfirm: changePlayers,
            })
          }
        >
          Change players
        </button>
        <button
          className="btn danger-outline"
          type="button"
          onClick={confirmEnd}
          disabled={busyAction === 'end'}
        >
          End game
        </button>
      </div>
      {dialogElement}
    </main>
  )
}

// Returns the party investigations made since roles were last assigned.
const getInvestigations = (events) => {
  const start = events.findLastIndex((event) => event.message.endsWith('roles assigned.'))
  return events.slice(start + 1).filter((event) => event.message.endsWith('was viewed.'))
}

const getRoleDistribution = (count) => {
  const distributions = {
    5: '3 Liberals, 1 Fascist, 1 Hitler (knows team)',
    6: '4 Liberals, 1 Fascist, 1 Hitler (knows team)',
    7: '4 Liberals, 2 Fascists, 1 Hitler (doesn’t know team)',
    8: '5 Liberals, 2 Fascists, 1 Hitler (doesn’t know team)',
    9: '5 Liberals, 3 Fascists, 1 Hitler (doesn’t know team)',
    10: '6 Liberals, 3 Fascists, 1 Hitler (doesn’t know team)',
  }
  return distributions[count] || ''
}

export default function App() {
  const { path, navigate } = useRoute()

  const match = path.match(/^\/g\/([a-z]{3}|[a-z]{5})$/)
  const gameId = match ? match[1] : null

  return (
    <>
      {match ? (
        <Game gameId={gameId} navigate={navigate} />
      ) : (
        <Home navigate={navigate} />
      )}
      <DevPanel gameId={gameId} />
    </>
  )
}
