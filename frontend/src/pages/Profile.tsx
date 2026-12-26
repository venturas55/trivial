import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  deleteGame,
  fetchHistory,
  fetchMe,
  fetchMyGames,
  type ActiveGameSummary,
  type HistoryGame,
  type MeResponse,
} from '../api';

const CATEGORY_LABELS: Record<string, string> = {
  geography: 'Geografía',
  history: 'Historia',
  arts_and_literature: 'Arte y literatura',
  science: 'Ciencia y naturaleza',
  sport_and_leisure: 'Deportes y ocio',
  entertainment: 'Entretenimiento',
};

const STATUS_LABELS: Record<string, string> = {
  FINISHED: 'Finalizada',
  CANCELLED: 'Cancelada',
  ACTIVE: 'En curso',
  LOBBY: 'Lobby',
  PAUSED: 'Pausada',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(new Date(value));
}

export function Profile() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [history, setHistory] = useState<HistoryGame[]>([]);
  const [activeGames, setActiveGames] = useState<ActiveGameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchMe(), fetchHistory(), fetchMyGames()])
      .then(([profile, games, currentGames]) => {
        setMe(profile);
        setHistory(games);
        setActiveGames(currentGames);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'No se pudo cargar el perfil'))
      .finally(() => setLoading(false));
  }, []);

  const handleDeleteGame = async (game: ActiveGameSummary) => {
    if (!game.isHost || game.status !== 'LOBBY') return;
    if (!window.confirm(`¿Borrar la partida ${game.code}?`)) return;
    try {
      await deleteGame(game.code);
      setActiveGames((current) => current.filter((item) => item.code !== game.code));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo borrar la partida');
    }
  };

  const curiosities = useMemo(() => {
    if (!me) return [];
    const categories = me.categoryStats.filter((item) => item.questionsAnswered > 0);
    const hardest = [...categories].sort(
      (a, b) =>
        a.questionsCorrect / a.questionsAnswered - b.questionsCorrect / b.questionsAnswered,
    )[0];
    const strongest = [...categories].sort(
      (a, b) =>
        b.questionsCorrect / b.questionsAnswered - a.questionsCorrect / a.questionsAnswered,
    )[0];
    return [
      me.stats.fastestCorrectMs !== null
        ? `Respuesta correcta más rápida: ${(me.stats.fastestCorrectMs / 1000).toFixed(1)} s.`
        : null,
      me.stats.bestStreak > 0 ? `Mejor racha: ${me.stats.bestStreak} aciertos seguidos.` : null,
      strongest
        ? `Mejor categoría: ${CATEGORY_LABELS[strongest.category] ?? strongest.category} (${Math.round((strongest.questionsCorrect / strongest.questionsAnswered) * 100)}%).`
        : null,
      hardest && hardest !== strongest
        ? `Categoría con más fallos: ${CATEGORY_LABELS[hardest.category] ?? hardest.category}.`
        : null,
      me.curiosities.mostFailedQuestion
        ? `Pregunta más fallada: “${me.curiosities.mostFailedQuestion.prompt}” (${me.curiosities.mostFailedQuestion.failures} fallos).`
        : null,
    ].filter((item): item is string => Boolean(item));
  }, [me]);

  if (loading) return <main className="page"><section className="card"><p>Cargando perfil...</p></section></main>;
  if (error || !me) {
    return (
      <main className="page">
        <section className="card">
          <div className="notice bad-box">{error ?? 'Necesitas iniciar sesión.'}</div>
          <Link className="btn btn-secondary" to="/">Volver</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <section className="card profile-page">
        <Link className="back-link" to="/">← Volver al inicio</Link>
        <p className="eyebrow">Fase 6 · Perfil</p>
        <div className="profile profile-heading">
          {me.user.avatarUrl && <img className="avatar" src={me.user.avatarUrl} alt="" />}
          <div>
            <h1 className="profile-title">{me.user.name}</h1>
            <p className="muted">{me.user.email ?? 'Jugador de Trivial'}</p>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card"><strong>{me.stats.gamesPlayed}</strong><span>Partidas</span></div>
          <div className="stat-card"><strong>{me.stats.gamesWon}</strong><span>Victorias</span></div>
          <div className="stat-card"><strong>{Math.round(me.stats.accuracy * 100)}%</strong><span>Acierto</span></div>
          <div className="stat-card"><strong>{me.stats.questionsAnswered}</strong><span>Preguntas</span></div>
        </div>

        <div className="grid">
          <section className="panel">
            <h2>Estadísticas por categoría</h2>
            {me.categoryStats.length === 0 ? <p className="muted">Aún no hay respuestas.</p> : (
              <div className="category-stats">
                {me.categoryStats.map((item) => (
                  <div className="category-stat" key={item.category}>
                    <span>{CATEGORY_LABELS[item.category] ?? item.category}</span>
                    <strong>{item.questionsCorrect}/{item.questionsAnswered}</strong>
                    <span className="muted small">
                      {Math.round((item.questionsCorrect / item.questionsAnswered) * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="panel">
            <h2>Curiosidades</h2>
            {curiosities.length === 0 ? <p className="muted">Juega algunas partidas para descubrirlas.</p> : (
              <ul>{curiosities.map((item) => <li key={item}>{item}</li>)}</ul>
            )}
            {me.stats.averageResponseMs !== null && (
              <p className="muted small">Tiempo medio: {(me.stats.averageResponseMs / 1000).toFixed(1)} s</p>
            )}
          </section>
        </div>

        <section className="panel panel-wide active-games-panel">
          <div className="active-games-heading">
            <div>
              <h2>Mis partidas en curso</h2>
              <p className="muted small">Accede rápidamente a tus salas pendientes.</p>
            </div>
          </div>
          {activeGames.length === 0 ? (
            <p className="muted">No tienes partidas en curso.</p>
          ) : (
            <div className="active-games-list">
              {activeGames.map((game) => (
                <div className="active-game-row" key={game.code}>
                  <div>
                    <strong>Partida {game.code}</strong>
                    <span className="muted small">
                      {STATUS_LABELS[game.status] ?? game.status} · {game.playerCount} jugador
                      {game.playerCount === 1 ? '' : 'es'}{game.isHost ? ' · Anfitrión' : ''}
                    </span>
                  </div>
                  <div className="active-game-actions">
                    <Link
                      className="btn btn-primary active-game-join"
                      to={`/${game.isHost ? 'host' : 'play'}/${game.code}`}
                    >
                      {game.isHost ? 'Abrir partida' : 'Unirse ahora'}
                    </Link>
                    {game.isHost && game.status === 'LOBBY' && (
                      <button
                        className="btn btn-danger"
                        type="button"
                        onClick={() => void handleDeleteGame(game)}
                      >
                        Borrar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel panel-wide">
          <h2>Historial reciente</h2>
          {history.length === 0 ? <p className="muted">Todavía no has jugado ninguna partida.</p> : (
            <div className="history-list">
              {history.map((game) => (
                <div className="history-row" key={game.id}>
                  <div>
                    <strong>{game.code}</strong>
                    <span className="muted small">{formatDate(game.endedAt ?? game.createdAt)}</span>
                  </div>
                  <div className="history-result">
                    <span className={`pill ${game.won ? 'ok-pill' : ''}`}>
                      {game.won ? 'Victoria' : STATUS_LABELS[game.status] ?? game.status}
                    </span>
                    <span className="muted small">
                      {game.questionsCorrect}/{game.questionsAnswered} aciertos
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
