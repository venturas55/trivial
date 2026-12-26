import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL, createGame, fetchMyGames, joinGame, logout, type ActiveGameSummary } from '../api';
import { useMe } from '../hooks/useMe';

const AUTH_ERRORS: Record<string, string> = {
  google_denied: 'Acceso con Google cancelado.',
  invalid_state: 'Sesión de autorización inválida. Inténtalo de nuevo.',
  missing_id_token: 'Google no devolvió un token de identidad.',
  invalid_identity: 'No se pudo verificar la identidad de Google.',
  oauth_disabled: 'Google OAuth no está habilitado.',
  oauth_failed: 'No se pudo completar el acceso con Google.',
};

export function Home() {
  const { me, setMe, info, health, loading, error } = useMe();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeGames, setActiveGames] = useState<ActiveGameSummary[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!me) {
      setActiveGames([]);
      setGamesError(null);
      return () => {
        cancelled = true;
      };
    }

    setGamesLoading(true);
    void fetchMyGames()
      .then((games) => {
        if (!cancelled) {
          setActiveGames(games);
          setGamesError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setGamesError(e instanceof Error ? e.message : 'No se pudieron cargar tus partidas');
        }
      })
      .finally(() => {
        if (!cancelled) setGamesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [me]);

  const params = new URLSearchParams(window.location.search);
  const authError = params.get('auth_error');
  const authOk = params.get('auth') === 'ok';
  if (authOk) window.history.replaceState({}, '', window.location.pathname);

  const handleCreate = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const game = await createGame();
      navigate(`/host/${game.code}`);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo crear la partida');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setActionError('Introduce un código válido');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const game = await joinGame(clean);
      navigate(`/play/${game.code}`);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo unir');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setMe(null);
    setActiveGames([]);
  };

  const statusLabel: Record<ActiveGameSummary['status'], string> = {
    LOBBY: 'Sala de espera',
    ACTIVE: 'En juego',
    PAUSED: 'Pausada',
  };

  return (
    <main className="page">
      <div className="bg-shape bg-shape-a" />
      <div className="bg-shape bg-shape-b" />
      <section className="card">
        <p className="eyebrow">Trivial · Juego multijugador</p>
        <h1>TRIVIAL</h1>
        <p className="subtitle">
          Crea una partida para la tele y reparte controles a hasta 6 jugadores mediante QR.
        </p>

        {(authError || authOk) && (
          <div className={authError ? 'notice bad-box' : 'notice ok-box'}>
            {authError ? (AUTH_ERRORS[authError] ?? `Error de acceso: ${authError}`) : 'Sesión iniciada correctamente.'}
          </div>
        )}
        {actionError && <div className="notice bad-box">{actionError}</div>}

        <div className="grid">
          <div className="panel">
            <h2>Cuenta</h2>
            {me ? (
              <>
                <div className="profile">
                  {me.user.avatarUrl && <img className="avatar" src={me.user.avatarUrl} alt="" />}
                  <div>
                    <strong>{me.user.name}</strong>
                    {me.user.email && <p className="muted small">{me.user.email}</p>}
                  </div>
                </div>
                <p className="muted small">
                  Partidas: {me.stats.gamesPlayed} · Ganadas: {me.stats.gamesWon} ·
                  Aciertos: {Math.round(me.stats.accuracy * 100)}%
                </p>
                <p className="muted small">
                  Preguntas: {me.stats.questionsAnswered} · Racha máxima: {me.stats.bestStreak}
                  {me.stats.averageResponseMs !== null &&
                    ` · Media: ${(me.stats.averageResponseMs / 1000).toFixed(1)} s`}
                </p>
                <Link className="btn btn-secondary" to="/profile">
                  Ver perfil e historial
                </Link>
                <button className="btn btn-secondary" type="button" onClick={handleLogout}>
                  Cerrar sesión
                </button>
              </>
            ) : (
              <>
                <p className="muted">Inicia sesión para crear o unirte a partidas.</p>
                {info?.auth.googleEnabled ? (
                  <a className="btn btn-primary" href={`${API_URL}/api/auth/google`}>
                    Entrar con Google
                  </a>
                ) : (
                  <p className="notice muted-box">Google OAuth pendiente de configurar en <code>.env</code>.</p>
                )}
              </>
            )}
          </div>

          <div className="panel">
            <h2>Servicios</h2>
            <p>Frontend: <span className="ok">OK</span></p>
            <p>Backend: {health ? <span className="ok">OK · {health.status}</span> : error ? <span className="bad">Sin conexión · {error}</span> : <span className="muted">Comprobando...</span>}</p>
            <p>Base de datos: {health?.db === 'up' ? <span className="ok">Conectada</span> : <span className="muted">No disponible</span>}</p>
            <p>Tiempo real: <span className="ok">{info?.realtime ?? '...'}</span></p>
          </div>
        </div>

        <div className="grid">
          <div className="panel">
            <h2>Crear partida</h2>
            <p className="muted">Serás el anfitrión y obtendrás un código QR para la pantalla principal.</p>
            <button
              className="btn btn-primary"
              type="button"
              disabled={!me || busy || !health?.ok}
              onClick={handleCreate}
            >
              Crear partida
            </button>
          </div>
          <div className="panel">
            <h2>Unirse con código</h2>
            <form onSubmit={handleJoin} className="join-form">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="CÓDIGO"
                maxLength={8}
                disabled={!me || busy}
              />
              <button className="btn btn-primary" type="submit" disabled={!me || busy}>
                Unirse
              </button>
            </form>
          </div>
        </div>

        {me && (
          <section className="panel panel-wide active-games-panel">
            <div className="active-games-heading">
              <div>
                <h2>Mis partidas en curso</h2>
                <p className="muted small">Continúa una partida pendiente o vuelve a su sala.</p>
              </div>
              {gamesLoading && <span className="muted small">Cargando...</span>}
            </div>
            {gamesError && <div className="notice bad-box">{gamesError}</div>}
            {!gamesLoading && !gamesError && activeGames.length === 0 && (
              <p className="muted">No tienes partidas en curso.</p>
            )}
            {activeGames.length > 0 && (
              <div className="active-games-list">
                {activeGames.map((game) => (
                  <div className="active-game-row" key={game.code}>
                    <div>
                      <strong>Partida {game.code}</strong>
                      <span className="muted small">
                        {statusLabel[game.status]} · {game.playerCount} jugador
                        {game.playerCount === 1 ? '' : 'es'}{game.isHost ? ' · Anfitrión' : ''}
                      </span>
                    </div>
                    <Link
                      className="btn btn-primary active-game-join"
                      to={`/${game.isHost ? 'host' : 'play'}/${game.code}`}
                    >
                      {game.isHost ? 'Abrir partida' : 'Unirse ahora'}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="panel panel-wide">
          <p className="muted small">
            Fase activa: {info?.phase ?? '...'} · Configuración, sala de espera y controles de anfitrión operativos.
          </p>
        </div>
      </section>
    </main>
  );
}
