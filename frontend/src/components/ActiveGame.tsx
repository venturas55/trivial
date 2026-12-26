import { useEffect, useState } from 'react';
import type {
  AnswerFeedback,
  GameState,
  PrivateQuestionView,
} from '../api';
import { emitAnswer, emitMove, emitRoll } from '../realtime';
import { Board } from './Board';

type Props = {
  state: GameState;
  meUserId: string;
  isHost: boolean;
  question: PrivateQuestionView | null;
  feedback: AnswerFeedback | null;
  onFeedback: (result: AnswerFeedback | null) => void;
  onError: (message: string) => void;
  onHostAction: (action: 'pause' | 'resume' | 'finish') => Promise<void>;
  busy: boolean;
};

function countBits(mask: number): number {
  let n = 0;
  let v = mask;
  while (v > 0) {
    n += v & 1;
    v >>= 1;
  }
  return n;
}

function categoryLabel(state: GameState, id: string | null): string {
  return state.config.categories.find((c) => c.id === id)?.label ?? 'Pregunta';
}

function categoryColor(state: GameState, id: string | null): string {
  return state.config.categories.find((c) => c.id === id)?.color ?? '#457b9d';
}

export function ActiveGame({
  state,
  meUserId,
  isHost,
  question,
  feedback,
  onFeedback,
  onError,
  onHostAction,
  busy,
}: Props) {
  const [now, setNow] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const deadline = question?.deadlineAt ?? state.currentTurn?.question?.deadlineAt ?? null;
  const totalSec = question?.timeSec ?? state.currentTurn?.question?.timeSec ?? state.config.turnTimeSec;
  const remainingMs = deadline ? Math.max(0, new Date(deadline).getTime() - now) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const timerPct = Math.min(100, Math.max(0, (remainingMs / (totalSec * 1000)) * 100));

  const activePlayer = state.players.find((p) => p.id === state.currentTurnPlayerId);
  const winner = state.players.find((p) => p.id === state.winnerPlayerId);
  const isMyTurn = activePlayer?.userId === meUserId;
  const canRoll = state.status === 'ACTIVE' && state.phase === 'TURN_ROLL' && isMyTurn && !question;
  const canMove = state.status === 'ACTIVE' && state.phase === 'TURN_MOVE' && isMyTurn;
  const moveOptions = state.currentTurn?.moveOptions ?? [];

  const handleRoll = async () => {
    setRolling(true);
    onFeedback(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await emitRoll();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'No se pudo tirar el dado');
    } finally {
      setRolling(false);
    }
  };

  const handleMove = async (position: number) => {
    try {
      await emitMove(position);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'No se pudo mover la ficha');
    }
  };

  const handleAnswer = async (optionIndex: number) => {
    if (!question || submitting) return;
    setSubmitting(true);
    setSelected(optionIndex);
    try {
      await emitAnswer(question.id, optionIndex);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'No se pudo enviar la respuesta');
    } finally {
      setSubmitting(false);
    }
  };

  const lastResult = state.lastResult;
  const resultPlayer = lastResult
    ? state.players.find((p) => p.id === lastResult.playerId)
    : null;

  return (
    <div className={`active-game ${isHost ? 'tv-view' : 'mobile-view'}`}>
      <div className="active-main">
        <Board state={state} compact={!isHost} />

        {isHost && (
          <div className="tv-status panel">
            <div className="tv-status-row">
              <strong>
                {winner
                  ? `🏆 ¡${winner.displayName} ha ganado!`
                  : activePlayer
                    ? `Turno de ${activePlayer.displayName}`
                    : 'Esperando jugadores'}
              </strong>
              <span className="pill">{state.phase}</span>
            </div>

            {deadline && state.status === 'ACTIVE' && state.currentTurn?.question && (
              <div className="timer-block">
                <div className="timer-head">
                  <span>
                    {categoryLabel(state, state.currentTurn.category)}
                    {state.currentTurn.question.isCenter ? ' · Fase central' : ''}
                    {state.currentTurn.question.isWedge ? ' · ¡Quesito!' : ''}
                  </span>
                  <strong className={remainingSec <= 5 ? 'timer-danger' : ''}>{remainingSec} s</strong>
                </div>
                <div className="timer-track">
                  <div className="timer-fill" style={{ width: `${timerPct}%` }} />
                </div>
              </div>
            )}

            {lastResult && (
              <div
                className={`notice ${
                  lastResult.result === 'CORRECT' ? 'ok-box' : 'bad-box'
                } result-banner`}
              >
                <strong>{resultPlayer?.displayName}</strong>:{' '}
                {lastResult.result === 'CORRECT'
                  ? '¡Acierto!'
                  : lastResult.result === 'TIMEOUT'
                    ? 'Tiempo agotado'
                    : 'Falló'}
                {' · '}
                {lastResult.earnedWedge
                  ? '¡Nuevo quesito!'
                  : lastResult.clearedCenterCategory
                    ? `Central superada: ${categoryLabel(state, lastResult.clearedCenterCategory)}`
                    : categoryLabel(state, lastResult.category)}
                {lastResult.responseMs != null && ` · ${(lastResult.responseMs / 1000).toFixed(1)} s`}
              </div>
            )}

            {canRoll && (
              <button className="btn btn-primary dice-button" type="button" disabled={rolling} onClick={handleRoll}>
                <span className={rolling ? 'dice-face dice-rolling' : 'dice-face'}>🎲</span>
                {rolling ? 'Lanzando...' : 'Lanzar dado'}
              </button>
            )}

            {canMove && (
              <div className="move-card">
                <h3>Elige tu casilla</h3>
                <div className="move-options">
                  {moveOptions.map((option) => (
                    <button
                      className="move-option"
                      type="button"
                      key={option.position}
                      onClick={() => handleMove(option.position)}
                    >
                      <strong>Casilla {option.position + 1}</strong>
                      <span>{categoryLabel(state, option.category)}</span>
                      {option.isWedge && <em>Quesito</em>}
                      {option.isRollAgain && <em>Vuelve a tirar</em>}
                      {option.isCenter && <em>Central</em>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {state.status === 'PAUSED' && (
              <div className="notice warn-box">Partida pausada por el anfitrión</div>
            )}
          </div>
        )}
      </div>

      <aside className="active-side">
        <section className="panel">
          <h2>Jugadores</h2>
          <div className="player-list">
            {state.players.map((p) => {
              const wedges = countBits(p.wedgesMask & ((1 << state.config.targetWedges) - 1));
              const pending = countBits(p.finalPendingMask);
              return (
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
                      {p.isConnected ? 'En línea' : 'Desconectado'} · Quesitos {wedges}/
                      {state.config.targetWedges}
                      {wedges === state.config.targetWedges && ` · Central: ${state.config.targetWedges - pending} acertadas`}
                    </span>
                  </div>
                  {state.currentTurnPlayerId === p.id && state.status === 'ACTIVE' && (
                    <span className="pill accent-pill">Turno</span>
                  )}
                  {state.winnerPlayerId === p.id && <span className="pill ok-pill">Ganador</span>}
                </div>
              );
            })}
          </div>
        </section>

        {(!isHost || (isMyTurn && question)) && (
          <section className="panel question-panel">
            {state.status === 'FINISHED' ? (
              <div className="notice ok-box">
                <h2>🏆 Partida finalizada</h2>
                <p>
                  Ganador: <strong>{winner?.displayName ?? '—'}</strong>
                </p>
              </div>
            ) : state.status === 'PAUSED' ? (
              <div className="notice warn-box">La partida está pausada.</div>
            ) : feedback && !canRoll && !canMove ? (
              <div className={`notice ${feedback.result === 'CORRECT' ? 'ok-box' : 'bad-box'}`}>
                <h2>
                  {feedback.result === 'CORRECT'
                    ? '¡Correcto!'
                    : feedback.result === 'TIMEOUT'
                      ? '⏱ Tiempo agotado'
                      : 'Incorrecto'}
                </h2>
                {feedback.correctAnswer && <p>Respuesta correcta: {feedback.correctAnswer}</p>}
                {feedback.earnedWedge && <p>🎉 ¡Has conseguido un quesito!</p>}
                {feedback.clearedCenterCategory && (
                  <p>✅ Categoría central completada: {feedback.clearedCenterCategory}</p>
                )}
                {feedback.responseMs != null && (
                  <p className="small">Tiempo: {(feedback.responseMs / 1000).toFixed(1)} s</p>
                )}
                <p className="small muted">Preparando el siguiente turno...</p>
              </div>
            ) : question ? (
              <>
                <div className="question-meta">
                  <span
                    className="pill"
                    style={{ background: categoryColor(state, question.category), color: '#fff' }}
                  >
                    {categoryLabel(state, question.category)}
                  </span>
                  {question.isCenter && <span className="pill accent-pill">Fase central</span>}
                  {question.isWedge && <span className="pill ok-pill">¡Quesito en juego!</span>}
                </div>
                <div className="timer-block">
                  <div className="timer-head">
                    <span>Tiempo restante</span>
                    <strong className={remainingSec <= 5 ? 'timer-danger' : ''}>{remainingSec} s</strong>
                  </div>
                  <div className="timer-track">
                    <div className="timer-fill" style={{ width: `${timerPct}%` }} />
                  </div>
                </div>
                {remainingMs > 0 ? (
                  <>
                    <p className="question-prompt">{question.prompt}</p>
                    <div className="options">
                      {question.options.map((option, index) => (
                        <button
                          key={index}
                          type="button"
                          className={`option-btn ${selected === index ? 'selected' : ''}`}
                          disabled={submitting}
                          onClick={() => handleAnswer(index)}
                        >
                          <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                          <span>{option}</span>
                        </button>
                      ))}
                    </div>
                    {!question.translated && <p className="muted small">Pregunta en inglés (traducción no disponible)</p>}
                  </>
                ) : (
                  <p className="notice bad-box">El tiempo ha terminado. Resolviendo turno...</p>
                )}
              </>
            ) : canMove ? (
              <div className="roll-card move-card">
                <h2>🎲 Has sacado {state.currentTurn?.diceValue}</h2>
                <p className="muted">Elige una casilla a la que avanzar:</p>
                <div className="move-options">
                  {moveOptions.map((option) => (
                    <button
                      className="move-option"
                      type="button"
                      key={option.position}
                      onClick={() => handleMove(option.position)}
                    >
                      <strong>Casilla {option.position + 1}</strong>
                      <span>{categoryLabel(state, option.category)}</span>
                      {option.isWedge && <em>Quesito</em>}
                      {option.isRollAgain && <em>Vuelve a tirar</em>}
                      {option.isCenter && <em>Central</em>}
                    </button>
                  ))}
                </div>
              </div>
            ) : canRoll ? (
              <div className="roll-card">
                <h2>¡Es tu turno!</h2>
                {feedback && (
                  <p>{feedback.result === 'CORRECT' ? '¡Correcto!' : 'Vuelve a tirar.'} {feedback.correctAnswer}</p>
                )}
                <p className="muted">Tira el dado para moverte y recibir tu pregunta.</p>
                <button className="btn btn-primary btn-lg dice-button" type="button" disabled={rolling} onClick={handleRoll}>
                  <span className={rolling ? 'dice-face dice-rolling' : 'dice-face'}>🎲</span>
                  {rolling ? 'Lanzando...' : 'Lanzar dado'}
                </button>
              </div>
            ) : (
              <div className="roll-card">
                <h2>Espera tu turno</h2>
                <p className="muted">
                  {activePlayer ? `Ahora juega ${activePlayer.displayName}.` : 'Preparando partida...'}
                </p>
                {state.currentTurn?.diceValue != null && !state.currentTurn.question && (
                  <p className="pill">🎲 {state.currentTurn.diceValue}</p>
                )}
              </div>
            )}
          </section>
        )}

        {isHost && (
          <section className="panel">
            <h2>Control del anfitrión</h2>
            <div className="host-controls">
              {state.status === 'ACTIVE' && (
                <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => onHostAction('pause')}>
                  Pausar
                </button>
              )}
              {state.status === 'PAUSED' && (
                <button className="btn btn-primary" type="button" disabled={busy} onClick={() => onHostAction('resume')}>
                  Reanudar
                </button>
              )}
              {state.status !== 'FINISHED' && (
                <button className="btn btn-danger" type="button" disabled={busy} onClick={() => onHostAction('finish')}>
                  Finalizar partida
                </button>
              )}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
