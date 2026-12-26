import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  PUBLIC_URL,
  fetchGame,
  gameAction,
  joinGame,
  updateGameConfig,
  type GameConfigInput,
  type GameState,
} from '../api';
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

export function GameRoom({ mode }: Props) {
  const { code = '' } = useParams();
  const { me, info, loading: authLoading } = useMe();
  const [state, setState] = useState<GameState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<GameConfigInput | null>(null);
  const [copied, setCopied] = useState(false);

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
      if (!isPlayer && game.status === 'LOBBY') {
        game = await joinGame(code);
      }
      setState(game);
      setDraft(configFromState(game));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar la partida');
    }
  }, [code, me]);

  useEffect(() => {
    if (!authLoading) void loadInitial();
  }, [authLoading, loadInitial]);

  useEffect(() => {
    if (!me || !state || !state.players.some((p) => p.userId === me.user.id)) return;
    const disconnect = connectGameSocket(
      code,
      (next) => {
        setState(next);
        setDraft(configFromState(next));
      },
      (message) => setError(message),
      setConnected,
    );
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
      const next = await gameAction(code, action);
      setState(next);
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
      const next = await updateGameConfig(code, draft);
      setState(next);
      setDraft(configFromState(next));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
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

  if (authLoading || (!me && !error)) {
    return <main className="page"><div className="card"><h1>Cargando...</h1></div></main>;
  }

  if (!me) {
    return (
      <main className="page">
        <div className="card">
          <h1>Acceso requerido</h1>
          <p className="subtitle">Inicia sesión con Google para entrar en la partida.</p>
          <a className="btn btn-primary" href="/">Volver al inicio</a>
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
    <main className={`page room-page ${mode === 'host' ? 'host-mode' : 'play-mode'}`}>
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
                <div
                  key={p.id}
                  className="player-row"
                  style={{ borderLeftColor: p.color }}
                >
                  {p.avatarUrl ? (
                    <img className="avatar" src={p.avatarUrl} alt="" />
                  ) : (
                    <div className="avatar avatar-fallback" style={{ background: p.color }}>
                      {p.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="player-info">
                    <strong>
                      {p.displayName} {p.isHost && <span className="crown" title="Anfitrión">★</span>}
                    </strong>
                    <span className="muted small">
                      {p.isConnected ? 'En línea' : 'Desconectado'} · Quesitos: {countBits(p.wedgesMask)}/{state.config.targetWedges}
                    </span>
                  </div>
                  {state.currentTurnPlayerId === p.id && state.status !== 'LOBBY' && (
                    <span className="pill accent-pill">Turno</span>
                  )}
                </div>
              ))}
            </div>
          </section>

          {isHost && state.status === 'LOBBY' && draft && (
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
              </div>
            </section>
          )}

          {isHost && state.status !== 'LOBBY' && (
            <section className="panel config-panel">
              <h2>Control del anfitrión</h2>
              <div className="host-controls">
                {state.status === 'ACTIVE' && (
                  <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => handleAction('pause')}>
                    Pausar
                  </button>
                )}
                {state.status === 'PAUSED' && (
                  <button className="btn btn-primary" type="button" disabled={busy} onClick={() => handleAction('resume')}>
                    Reanudar
                  </button>
                )}
                {state.status !== 'FINISHED' && (
                  <button className="btn btn-danger" type="button" disabled={busy} onClick={() => handleAction('finish')}>
                    Finalizar partida
                  </button>
                )}
              </div>
              {state.status === 'ACTIVE' && (
                <p className="notice muted-box">
                  Sala sincronizada. El tablero y las preguntas se activarán en la Fase 4.
                </p>
              )}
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
              {state.status === 'ACTIVE' && (
                <p className="notice muted-box">Espera tu turno. El juego llegará en la Fase 4.</p>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

function countBits(mask: number): number {
  let n = 0;
  let v = mask;
  while (v > 0) {
    n += v & 1;
    v >>= 1;
  }
  return n;
}
