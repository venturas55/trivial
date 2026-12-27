import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  API_URL,
  PUBLIC_URL,
  deleteGame,
  fetchGame,
  gameAction,
  joinGame,
  updateGameConfig,
  type AnswerFeedback,
  type GameConfigInput,
  type GameState,
  type PrivateQuestionView,
} from '../api';
import { ActiveGame } from '../components/ActiveGame';
import { useMe } from '../hooks/useMe';
import { connectGameSocket } from '../realtime';

type Props = { mode: 'host' | 'play' };

const STATUS_LABEL: Record<GameState['status'], string> = {
  LOBBY: 'Sala de espera',
  ACTIVE: 'En juego',
  PAUSED: 'Pausada',
  FINISHED: 'Finalizada',
  CANCELLED: 'Cancelada',
};

function configFromState(state: GameState): GameConfigInput {
  return {
    turnTimeSec: state.config.turnTimeSec,
    difficulty: state.config.difficulty,
    provider: state.config.provider,
    maxPlayers: state.config.maxPlayers,
    categories: state.config.categories.map((c) => c.id),
  };
}

function sameConfig(a: GameConfigInput, b: GameConfigInput): boolean {
  return (
    a.turnTimeSec === b.turnTimeSec &&
    a.difficulty === b.difficulty &&
    a.provider === b.provider &&
    a.maxPlayers === b.maxPlayers &&
    a.categories.join() === b.categories.join()
  );
}

export function GameRoom({ mode }: Props) {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { me, info, loading: authLoading } = useMe();
  const [state, setState] = useState<GameState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<GameConfigInput | null>(null);
  const [copied, setCopied] = useState(false);
  const [question, setQuestion] = useState<PrivateQuestionView | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);

  const [clockOffset, setClockOffset] = useState(0);
  const latest = useRef<GameState | null>(null);

  /** Aplica un estado del servidor, ignorando los que lleguen desordenados. */
  const applyState = useCallback((next: GameState) => {
    const previous = latest.current;
    if (previous && previous.code === next.code && next.stateVersion < previous.stateVersion) return;
    latest.current = next;
    setState(next);
    setClockOffset(new Date(next.serverTime).getTime() - Date.now());
    // Solo se repone el borrador si la configuración guardada ha cambiado: que entre
    // un jugador no debe borrar lo que el anfitrión está editando.
    const saved = configFromState(next);
    if (!previous || !sameConfig(configFromState(previous), saved)) setDraft(saved);
    const activeQuestionId = next.currentTurn?.question?.id;
    setQuestion((current) => (current && current.id === activeQuestionId ? current : null));
    if (next.phase === 'TURN_ROLL' || next.status === 'LOBBY') setFeedback(null);
  }, []);

  const loadInitial = useCallback(async () => {
    if (!me) return;
    try {
      setError(null);
      let game = await fetchGame(code);
      if (!game) {
        setError('Partida no encontrada');
        return;
      }
      const isPlayer = game.players.some((p) => p.userId === me.user.id);
      // Si la partida ya empezó, el servidor lo rechaza con un mensaje claro.
      if (!isPlayer) game = await joinGame(code);
      applyState(game);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar la partida');
    }
  }, [applyState, code, me]);

  useEffect(() => {
    if (!authLoading) void loadInitial();
  }, [authLoading, loadInitial]);

  useEffect(() => {
    if (!me || !state || !state.players.some((p) => p.userId === me.user.id)) return;
    const disconnect = connectGameSocket(code, {
      onState: applyState,
      onQuestion: (next) => {
        setError(null);
        setFeedback(null);
        setQuestion(next);
      },
      onAnswerResult: (result) => {
        setQuestion(null);
        setFeedback(result);
      },
      onError: (message) => setError(message),
      onConnection: (online) => {
        setConnected(online);
        if (online) setError(null);
      },
      onDeleted: (message) => {
        setError(message);
        navigate('/');
      },
    });
    return disconnect;
    // Conectar una sola vez por código y usuario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, me?.user.id, state !== null]);

  const isHost = Boolean(me && state && state.hostUserId === me.user.id);
  const joinUrl = `${PUBLIC_URL}/play/${state?.code ?? code}`;

  const handleAction = async (action: 'start' | 'pause' | 'resume' | 'finish') => {
    setBusy(true);
    setError(null);
    try {
      // Iniciar aplica también los cambios de configuración sin guardar.
      if (action === 'start' && draft && state && !sameConfig(draft, configFromState(state))) {
        applyState(await updateGameConfig(code, draft));
      }
      applyState(await gameAction(code, action));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo ejecutar la acción');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      applyState(await updateGameConfig(code, draft));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!isHost || state?.status !== 'LOBBY') return;
    if (!window.confirm('¿Borrar esta partida y expulsar a los jugadores de la sala?')) return;
    setBusy(true);
    setError(null);
    try {
      await deleteGame(code);
      navigate('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo borrar la partida');
    } finally {
      setBusy(false);
    }
  };

  const toggleCategory = (id: string) => {
    if (!draft) return;
    const has = draft.categories.includes(id);
    if (has && draft.categories.length <= 2) return;
    const next = has
      ? draft.categories.filter((c) => c !== id)
      : [...draft.categories, id];
    setDraft({ ...draft, categories: next });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('No se pudo copiar el enlace');
    }
  };

  if (authLoading) {
    return <main className="page"><div className="card"><h1>Cargando...</h1></div></main>;
  }

  if (!me) {
    return (
      <main className="page">
        <div className="card">
          <h1>Acceso requerido</h1>
          <p className="subtitle">Inicia sesión con Google para entrar en la partida.</p>
          <a
            className="btn btn-primary"
            href={`${API_URL}/api/auth/google?returnTo=${encodeURIComponent(window.location.pathname)}`}
          >
            Iniciar sesión con Google
          </a>
          <a className="btn btn-secondary" href="/">Volver al inicio</a>
        </div>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="page">
        <div className="card">
          <h1>Sala {code}</h1>
          {error ? <p className="notice bad-box">{error}</p> : <p>Cargando partida...</p>}
          <a className="btn btn-secondary" href="/">Volver</a>
        </div>
      </main>
    );
  }

  return (
    <main className={`page room-page ${mode === 'host' ? 'host-mode' : 'play-mode'} ${state.status === 'LOBBY' ? '' : 'playing'}`}>
      <div className="room-shell">
        <header className="room-header">
          <div>
            <p className="eyebrow">Trivial · {mode === 'host' ? 'Pantalla principal' : 'Móvil'}</p>
            <h1>{state.code}</h1>
          </div>
          <div className="room-badges">
            <span className={`pill ${connected ? 'ok-pill' : 'warn-pill'}`}>
              {connected ? '● En tiempo real' : '○ Reconexión...'}
            </span>
            <span className="pill">{STATUS_LABEL[state.status]}</span>
            <a className="btn btn-secondary" href="/">Salir</a>
          </div>
        </header>

        {error && <div className="notice bad-box">{error}</div>}

        {state.status === 'LOBBY' ? (
          <div className="room-grid">
            <section className="panel qr-panel">
              <h2>{mode === 'host' ? 'Escanea para unirte' : 'Comparte el código'}</h2>
              <div className="qr-box">
                <QRCodeSVG value={joinUrl} size={mode === 'host' ? 210 : 160} bgColor="#ffffff" />
              </div>
              <p className="big-code">{state.code}</p>
              <p className="muted small">Máximo {state.config.maxPlayers} jugadores</p>
              <button className="btn btn-secondary" type="button" onClick={copyLink}>
                {copied ? 'Enlace copiado' : 'Copiar enlace'}
              </button>
            </section>

            <section className="panel players-panel">
              <h2>Jugadores ({state.players.length}/{state.config.maxPlayers})</h2>
              <div className="player-list">
                {state.players.map((p) => (
                  <div key={p.id} className="player-row" style={{ borderLeftColor: p.color }}>
                    {p.avatarUrl ? (
                      <img className="avatar" src={p.avatarUrl} alt="" />
                    ) : (
                      <div className="avatar avatar-fallback" style={{ background: p.color }}>
                        {p.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="player-info">
                      <strong>
                        {p.displayName} {p.isHost && <span className="crown">★</span>}
                      </strong>
                      <span className="muted small">
                        {p.isConnected ? 'En línea' : 'Desconectado'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {isHost && draft && (
              <section className="panel config-panel">
                <h2>Configuración de la partida</h2>
                <div className="config-grid">
                  <label>
                    Tiempo por pregunta
                    <select
                      value={draft.turnTimeSec}
                      onChange={(e) => setDraft({ ...draft, turnTimeSec: Number(e.target.value) })}
                    >
                      {[15, 20, 25, 30, 45, 60].map((v) => (
                        <option key={v} value={v}>{v} s</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Dificultad
                    <select
                      value={draft.difficulty}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          difficulty: e.target.value as GameConfigInput['difficulty'],
                        })
                      }
                    >
                      <option value="RANDOM">Aleatoria</option>
                      <option value="EASY">Fácil</option>
                      <option value="MEDIUM">Media</option>
                      <option value="HARD">Difícil</option>
                    </select>
                  </label>
                  <label>
                    API de preguntas
                    <select
                      value={draft.provider}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          provider: e.target.value as GameConfigInput['provider'],
                        })
                      }
                    >
                      <option value="THE_TRIVIA_API">The Trivia API</option>
                      <option value="OPENTDB">Open Trivia DB</option>
                    </select>
                  </label>
                  <label>
                    Jugadores máximos
                    <select
                      value={draft.maxPlayers}
                      onChange={(e) => setDraft({ ...draft, maxPlayers: Number(e.target.value) })}
                    >
                      {[2, 3, 4, 5, 6].map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="category-picker">
                  <p className="muted small">Categorías activas (mín. 2, máx. 6)</p>
                  <div className="chips">
                    {(info?.categories ?? state.config.categories).map((c) => {
                      const active = draft.categories.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`chip ${active ? 'chip-active' : ''}`}
                          style={active ? { background: c.color } : undefined}
                          onClick={() => toggleCategory(c.id)}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={busy}
                  onClick={handleSaveConfig}
                >
                  Guardar configuración
                </button>

                <div className="host-controls">
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={busy || state.players.length < 2}
                    onClick={() => handleAction('start')}
                  >
                    Iniciar partida
                  </button>
                  <button
                    className="btn btn-danger"
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                  >
                    Borrar partida
                  </button>
                </div>
              </section>
            )}

            {!isHost && (
              <section className="panel config-panel">
                <h2>Resumen</h2>
                <p>Fuente: {state.config.provider === 'THE_TRIVIA_API' ? 'The Trivia API' : 'Open Trivia DB'}</p>
                <p>Dificultad: {state.config.difficulty}</p>
                <p>Tiempo por pregunta: {state.config.turnTimeSec} s</p>
                <p>Condición: {state.config.targetWedges} quesitos + preguntas centrales</p>
                <div className="chips">
                  {state.config.categories.map((c) => (
                    <span key={c.id} className="chip chip-static" style={{ background: c.color }}>
                      {c.label}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <ActiveGame
            state={state}
            meUserId={me.user.id}
            isHost={isHost}
            question={question}
            feedback={feedback}
            clockOffset={clockOffset}
            onFeedback={setFeedback}
            onError={setError}
            onHostAction={handleAction}
            busy={busy}
          />
        )}
      </div>
    </main>
  );
}
