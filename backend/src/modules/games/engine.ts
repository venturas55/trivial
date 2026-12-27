import crypto from 'node:crypto';
import type { Server as SocketIOServer } from 'socket.io';
import { Prisma, type AnswerResult, type Game, type GamePlayer, type GameTurn, type QuestionUsed } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { CATEGORY_IDS } from '../questions/categories.js';
import { getUsedHashes, selectQuestion } from '../questions/service.js';
import {
  CENTER_POSITION,
  firstSetBit,
  hasWedge,
  reachableMoves,
  wedgeMaskForCategory,
} from './board.js';
import { GameError } from './errors.js';
import {
  applyHostAction,
  broadcastGameState,
  getGameState,
  setLastResult,
  setPlayerConnection,
} from './service.js';
import type { PrivateQuestionView, PublicAnswerResult } from './types.js';

type GameWithPlayers = Game & { players: GamePlayer[] };

type AnswerPayload = {
  questionId: string;
  optionIndex: number;
};

const questionTimers = new Map<string, NodeJS.Timeout>();

/** Margen para recargar la página o recuperar la red antes de perder el turno. */
const TURN_GRACE_MS = 10_000;
const turnCheckTimers = new Map<string, NodeJS.Timeout>();

/**
 * Serializa las acciones de cada partida: evita que un doble toque o una respuesta
 * que coincide con el fin del tiempo se procesen dos veces.
 */
const gameLocks = new Map<string, Promise<unknown>>();

async function withGameLock<T>(code: string, task: () => Promise<T>): Promise<T> {
  const key = code.toUpperCase();
  const previous = gameLocks.get(key) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(task);
  gameLocks.set(key, current);
  try {
    return await current;
  } finally {
    if (gameLocks.get(key) === current) gameLocks.delete(key);
  }
}

function clearTimer(code: string): void {
  const key = code.toUpperCase();
  const timer = questionTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    questionTimers.delete(key);
  }
}

function scheduleTimeout(io: SocketIOServer, code: string, deadlineAt: Date): void {
  clearTimer(code);
  const delay = Math.max(0, deadlineAt.getTime() - Date.now());
  const timer = setTimeout(() => {
    questionTimers.delete(code.toUpperCase());
    void resolveExpired(io, code.toUpperCase()).catch((err) =>
      console.warn(`[engine] timeout ${code}:`, err),
    );
  }, delay + 150);
  timer.unref?.();
  questionTimers.set(code.toUpperCase(), timer);
}

function emitToUser<T>(io: SocketIOServer, code: string, userId: string, event: string, data: T): void {
  const room = io.sockets.adapter.rooms.get(`game:${code.toUpperCase()}`);
  if (!room) return;
  for (const socketId of room) {
    const socket = io.sockets.sockets.get(socketId);
    if (socket && (socket.data.user as { id?: string } | undefined)?.id === userId) {
      socket.emit(event, data);
    }
  }
}

function activeCategories(game: Game): string[] {
  const raw = game.categoriesJson;
  if (Array.isArray(raw)) {
    const valid = raw
      .map(String)
      .filter((id) => CATEGORY_IDS.includes(id as (typeof CATEGORY_IDS)[number]));
    if (valid.length >= 2) return valid;
  }
  return [...CATEGORY_IDS];
}

function toPrivateQuestion(
  turn: GameTurn,
  question: QuestionUsed,
  isWedge: boolean,
  isCenter: boolean,
): PrivateQuestionView {
  const options = Array.isArray(question.translatedOptionsJson)
    ? question.translatedOptionsJson.map(String)
    : (question.optionsJson as string[]);
  const translated = Boolean(question.translatedPrompt);
  return {
    id: question.id,
    category: turn.category ?? question.category,
    optionCount: options.length,
    deadlineAt: (turn.deadlineAt ?? new Date()).toISOString(),
    timeSec: 0,
    isWedge,
    isCenter,
    prompt: translated ? question.translatedPrompt! : question.prompt,
    options,
    language: question.language,
    translated,
  };
}

async function loadLiveTurn(
  code: string,
): Promise<{ game: GameWithPlayers; turn: GameTurn; question: QuestionUsed } | null> {
  const game = await prisma.game.findUnique({
    where: { code },
    include: { players: true },
  });
  if (!game) return null;
  if (game.phase !== 'QUESTION' && game.phase !== 'CENTER_QUESTION') return null;
  if (!game.currentQuestionId) return null;

  const turn = await prisma.gameTurn.findFirst({
    where: { gameId: game.id, questionId: game.currentQuestionId },
    orderBy: { turnNumber: 'desc' },
  });
  const question = await prisma.questionUsed.findUnique({
    where: { id: game.currentQuestionId },
  });
  if (!turn || !question || turn.result !== null || !turn.deadlineAt) return null;
  return { game, turn, question };
}

function nextTurnPlayerId(game: GameWithPlayers, currentPlayerId: string): string {
  const ordered = [...game.players].sort((a, b) => a.seatOrder - b.seatOrder);
  const currentIndex = ordered.findIndex((p) => p.id === currentPlayerId);
  const count = ordered.length;
  for (let step = 1; step <= count; step += 1) {
    const candidate = ordered[(currentIndex + step + count) % count];
    if (!candidate.isEliminated && candidate.isConnected) return candidate.id;
  }
  return ordered[(currentIndex + 1 + count) % count]?.id ?? currentPlayerId;
}

async function applyResolution(
  io: SocketIOServer,
  game: GameWithPlayers,
  turn: GameTurn,
  question: QuestionUsed,
  result: AnswerResult,
  answerGiven: string | null,
  responseMs: number | null,
): Promise<void> {
  const key = game.code;
  clearTimer(key);

  const player = game.players.find((p) => p.id === turn.playerId);
  if (!player) throw new GameError('PLAYER_NOT_FOUND', 404, 'Jugador no encontrado');

  const isCorrect = result === 'CORRECT';
  const categories = activeCategories(game);
  const categoryIndex = categories.indexOf(turn.category ?? '');
  const now = new Date();
  const correctOptionIndex =
    typeof question.correctOptionIndex === 'number' ? question.correctOptionIndex : null;
  const options = Array.isArray(question.translatedOptionsJson)
    ? question.translatedOptionsJson.map(String)
    : (question.optionsJson as string[]);
  const correctAnswer = correctOptionIndex !== null ? options[correctOptionIndex] : null;

  const newStreak = isCorrect ? player.correctStreak + 1 : 0;
  let newWedgesMask = player.wedgesMask;
  let earnedWedge = false;
  let newFinalPendingMask = player.finalPendingMask;
  let clearedCenterCategory: string | null = null;
  let winner = false;
  let status = game.status;
  let phase: Game['phase'] = 'TURN_ROLL';
  let winnerPlayerId: string | null = null;
  let endedAt: Date | null = null;

  if (isCorrect && turn.isWedge && categoryIndex >= 0 && !hasWedge(player.wedgesMask, categoryIndex)) {
    newWedgesMask |= wedgeMaskForCategory(categoryIndex);
    earnedWedge = true;
  }

  if (turn.isCenter && categoryIndex >= 0 && isCorrect) {
    newFinalPendingMask &= ~wedgeMaskForCategory(categoryIndex);
    clearedCenterCategory = categories[categoryIndex];
    if (newFinalPendingMask === 0) {
      winner = true;
      status = 'FINISHED';
      phase = 'GAME_OVER';
      winnerPlayerId = player.id;
      endedAt = now;
      setLastResult(key, null);
    }
  }

  // En la central se sigue respondiendo hasta fallar.
  const rollAgain = !winner && turn.isCenter && isCorrect;
  const nextPlayerId = winner
    ? null
    : rollAgain
      ? player.id
      : nextTurnPlayerId(game, player.id);
  const globalStats = await prisma.playerStats.findUnique({
    where: { userId: player.userId },
  });
  const globalBestStreak = Math.max(globalStats?.bestStreak ?? 0, newStreak);
  const fastestCorrectMs =
    isCorrect && responseMs !== null
      ? Math.min(globalStats?.fastestCorrectMs ?? Number.MAX_SAFE_INTEGER, responseMs)
      : (globalStats?.fastestCorrectMs ?? null);

  await prisma.$transaction([
    prisma.answer.create({
      data: {
        gameId: game.id,
        turnId: turn.id,
        playerId: player.id,
        userId: player.userId,
        questionUsedId: question.id,
        category: turn.category ?? question.category,
        answerGiven,
        isCorrect,
        result,
        responseMs,
        timedOut: result === 'TIMEOUT',
      },
    }),
    prisma.gameTurn.update({
      where: { id: turn.id },
      data: { result, endedAt: now },
    }),
    prisma.gamePlayer.update({
      where: { id: player.id },
      data: {
        questionsAnswered: { increment: 1 },
        questionsCorrect: isCorrect ? { increment: 1 } : undefined,
        correctStreak: newStreak,
        bestStreak: Math.max(player.bestStreak, newStreak),
        wedgesMask: newWedgesMask,
        finalPendingMask: newFinalPendingMask,
      },
    }),
    prisma.playerStats.upsert({
      where: { userId: player.userId },
      create: {
        userId: player.userId,
        // gamesPlayed se contabiliza al iniciar la partida, no por respuesta.
        gamesPlayed: 0,
        gamesWon: winner ? 1 : 0,
        questionsAnswered: 1,
        questionsCorrect: isCorrect ? 1 : 0,
        totalResponseMs: responseMs ?? 0,
        bestStreak: newStreak,
        wedgesEarned: earnedWedge ? 1 : 0,
        fastestCorrectMs: isCorrect && responseMs !== null ? responseMs : null,
      },
      update: {
        gamesWon: winner ? { increment: 1 } : undefined,
        questionsAnswered: { increment: 1 },
        questionsCorrect: isCorrect ? { increment: 1 } : undefined,
        totalResponseMs: responseMs ? { increment: responseMs } : undefined,
        bestStreak: globalBestStreak,
        wedgesEarned: earnedWedge ? { increment: 1 } : undefined,
        fastestCorrectMs,
      },
    }),
    prisma.playerCategoryStats.upsert({
      where: { userId_category: { userId: player.userId, category: turn.category ?? question.category } },
      create: {
        userId: player.userId,
        category: turn.category ?? question.category,
        questionsAnswered: 1,
        questionsCorrect: isCorrect ? 1 : 0,
      },
      update: {
        questionsAnswered: { increment: 1 },
        questionsCorrect: isCorrect ? { increment: 1 } : undefined,
      },
    }),
    prisma.game.update({
      where: { code: key },
      data: {
        phase,
        status,
        winnerPlayerId,
        endedAt,
        currentQuestionId: null,
        currentTurnPlayerId: nextPlayerId,
        stateVersion: { increment: 1 },
      },
    }),
  ]);

  if (!winner) {
    const answerResult: PublicAnswerResult = {
      playerId: player.id,
      category: turn.category ?? question.category,
      result,
      correctOptionIndex,
      responseMs,
      earnedWedge,
      clearedCenterCategory,
      winner: false,
      rollAgain,
      at: now.toISOString(),
    };
    setLastResult(key, answerResult);
  }

  const state = await getGameState(key);
  if (state) io.to(`game:${key}`).emit('game:state', state);

  const feedback = {
    questionId: question.id,
    result,
    correctOptionIndex,
    correctAnswer,
    responseMs,
    earnedWedge,
    clearedCenterCategory,
    winner,
    rollAgain,
    wedgesMask: newWedgesMask,
    finalPendingMask: newFinalPendingMask,
  };
  emitToUser(io, key, player.userId, 'game:answer_result', feedback);
}

/** Resuelve por timeout si la pregunta activa ya expiró (útil tras reinicios). */
export function resolveExpired(io: SocketIOServer, code: string): Promise<void> {
  return withGameLock(code, () => resolveExpiredLocked(io, code));
}

async function resolveExpiredLocked(io: SocketIOServer, code: string): Promise<void> {
  const live = await loadLiveTurn(code.toUpperCase());
  if (!live) return;
  if (live.game.status !== 'ACTIVE' || live.game.pausedAt) {
    clearTimer(code);
    return;
  }
  const deadline = live.turn.deadlineAt!;
  if (deadline.getTime() > Date.now()) {
    scheduleTimeout(io, code, deadline);
    return;
  }
  await applyResolution(io, live.game, live.turn, live.question, 'TIMEOUT', null, null);
}

async function activateQuestion(
  io: SocketIOServer,
  game: GameWithPlayers,
  player: GamePlayer,
  turn: GameTurn,
  categoryId: string,
  boardPosition: number,
  isCenter: boolean,
  isWedge: boolean,
): Promise<void> {
  const usedHashes = await getUsedHashes(game.id);
  const selected = await selectQuestion(game, categoryId, usedHashes);
  const now = new Date();
  const deadlineAt = new Date(now.getTime() + game.turnTimeSec * 1000);
  const questionUsed = await prisma.questionUsed.create({
    data: {
      gameId: game.id,
      provider: selected.question.provider,
      providerQuestionId: selected.question.providerQuestionId,
      normalizedHash: selected.question.normalizedHash,
      category: selected.question.category,
      difficulty: selected.question.difficulty,
      prompt: selected.question.prompt,
      correctAnswer: selected.question.correctAnswer,
      correctOptionIndex: selected.correctOptionIndex,
      optionsJson: selected.question.options,
      translatedPrompt: selected.translation.translated ? selected.translation.prompt : null,
      translatedOptionsJson: selected.translation.translated
        ? selected.translation.options
        : Prisma.JsonNull,
      language: selected.translation.language,
      rawPayloadJson: selected.question.rawPayload as object | undefined,
    },
  });
  const updatedTurn = await prisma.gameTurn.update({
    where: { id: turn.id },
    data: {
      phase: isCenter ? 'CENTER_QUESTION' : 'QUESTION',
      category: categoryId,
      isWedge,
      isCenter,
      questionId: questionUsed.id,
      startedAt: now,
      deadlineAt,
    },
  });
  await prisma.gamePlayer.update({
    where: { id: player.id },
    data: { boardPosition },
  });
  await prisma.game.update({
    where: { code: game.code },
    data: {
      phase: isCenter ? 'CENTER_QUESTION' : 'QUESTION',
      currentQuestionId: questionUsed.id,
      stateVersion: { increment: 1 },
    },
  });
  setLastResult(game.code, null);

  const state = (await getGameState(game.code))!;
  io.to(`game:${game.code}`).emit('game:state', state);
  const privateQuestion: PrivateQuestionView & { diceValue: number; boardPosition: number } = {
    ...toPrivateQuestion(updatedTurn, questionUsed, isWedge, isCenter),
    timeSec: game.turnTimeSec,
    diceValue: updatedTurn.diceValue!,
    boardPosition,
  };
  emitToUser(io, game.code, player.userId, 'game:question', privateQuestion);
  scheduleTimeout(io, game.code, deadlineAt);
}

/** Lanzar el dado. El jugador elige la casilla después en fase TURN_MOVE. */
export function rollTurn(io: SocketIOServer, code: string, userId: string): Promise<void> {
  return withGameLock(code, () => rollTurnLocked(io, code, userId));
}

async function rollTurnLocked(
  io: SocketIOServer,
  code: string,
  userId: string,
): Promise<void> {
  const key = code.toUpperCase();
  await resolveExpiredLocked(io, key);

  const game = await prisma.game.findUnique({
    where: { code: key },
    include: { players: true },
  });
  if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');
  if (game.status !== 'ACTIVE') throw new GameError('GAME_NOT_ACTIVE', 409, 'La partida no está activa');
  if (game.phase !== 'TURN_ROLL') {
    throw new GameError('NOT_ROLL_PHASE', 409, 'Aún hay una pregunta pendiente');
  }

  const player = game.players.find((p) => p.userId === userId);
  if (!player || game.currentTurnPlayerId !== player.id) {
    throw new GameError('NOT_YOUR_TURN', 403, 'No es tu turno');
  }

  const categories = activeCategories(game);
  const allWedges = (1 << categories.length) - 1;
  const isCenter = player.boardPosition === CENTER_POSITION && (player.wedgesMask & allWedges) === allWedges;
  const diceValue = crypto.randomInt(1, 7);
  const turnCount = await prisma.gameTurn.count({ where: { gameId: game.id } });
  const now = new Date();
  const turn = await prisma.gameTurn.create({
    data: {
      gameId: game.id,
      playerId: player.id,
      turnNumber: turnCount + 1,
      phase: isCenter ? 'CENTER_QUESTION' : 'TURN_MOVE',
      diceValue,
      category: null,
      isWedge: false,
      isCenter,
      startedAt: now,
    },
  });
  if (isCenter) {
    const pendingIndex = firstSetBit(player.finalPendingMask & allWedges);
    if (pendingIndex < 0) {
      throw new GameError('INVALID_FINAL_STATE', 409, 'Fase final sin categorías pendientes');
    }
    await activateQuestion(
      io,
      game,
      player,
      turn,
      categories[pendingIndex],
      CENTER_POSITION,
      true,
      false,
    );
    return;
  }

  await prisma.game.update({
    where: { code: key },
    data: { phase: 'TURN_MOVE', currentQuestionId: null, stateVersion: { increment: 1 } },
  });
  await broadcastGameState(io, key);
}

/** Valida y aplica la casilla elegida tras tirar el dado. */
export function moveTurn(
  io: SocketIOServer,
  code: string,
  userId: string,
  position: number,
): Promise<void> {
  return withGameLock(code, () => moveTurnLocked(io, code, userId, position));
}

async function moveTurnLocked(
  io: SocketIOServer,
  code: string,
  userId: string,
  position: number,
): Promise<void> {
  const key = code.toUpperCase();
  const game = await prisma.game.findUnique({ where: { code: key }, include: { players: true } });
  if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');
  if (game.status !== 'ACTIVE' || game.phase !== 'TURN_MOVE') {
    throw new GameError('NOT_MOVE_PHASE', 409, 'No hay un movimiento pendiente');
  }
  const player = game.players.find((item) => item.userId === userId);
  if (!player || player.id !== game.currentTurnPlayerId) {
    throw new GameError('NOT_YOUR_TURN', 403, 'No es tu turno');
  }
  const turn = await prisma.gameTurn.findFirst({
    where: { gameId: game.id, playerId: player.id, phase: 'TURN_MOVE', result: null },
    orderBy: { turnNumber: 'desc' },
  });
  if (!turn?.diceValue) throw new GameError('NO_DICE_ROLL', 409, 'Tira el dado primero');
  const categories = activeCategories(game);
  const option = reachableMoves(player.boardPosition, turn.diceValue, categories)
    .find((candidate) => candidate.position === position);
  if (!option) throw new GameError('INVALID_MOVE', 400, 'La casilla elegida no es alcanzable');
  if (
    option.tile.isCenter &&
    (player.wedgesMask & ((1 << categories.length) - 1)) !== (1 << categories.length) - 1
  ) {
    throw new GameError('CENTER_LOCKED', 403, 'Necesitas todos los quesitos para entrar en la central');
  }
  if (option.tile.isRollAgain) {
    await applyRollAgain(io, game, player, turn, option.position);
    return;
  }
  const isCenter = Boolean(option.tile.isCenter);
  const pendingIndex = firstSetBit(player.finalPendingMask & ((1 << categories.length) - 1));
  const categoryId =
    isCenter && pendingIndex >= 0 ? categories[pendingIndex] : option.tile.categoryId;
  const categoryIndex = categories.indexOf(categoryId);
  const isWedge =
    option.tile.isWedge &&
    categoryIndex >= 0 &&
    !hasWedge(player.wedgesMask, categoryIndex);
  await activateQuestion(
    io,
    game,
    player,
    turn,
    categoryId,
    option.position,
    isCenter,
    isWedge,
  );
}

/** Casilla de vuelve a tirar: mueve la ficha y conserva el turno, sin pregunta. */
async function applyRollAgain(
  io: SocketIOServer,
  game: Game,
  player: GamePlayer,
  turn: GameTurn,
  boardPosition: number,
): Promise<void> {
  await prisma.$transaction([
    prisma.gamePlayer.update({ where: { id: player.id }, data: { boardPosition } }),
    prisma.gameTurn.update({
      where: { id: turn.id },
      data: { phase: 'RESOLVED', endedAt: new Date() },
    }),
    prisma.game.update({
      where: { code: game.code },
      data: { phase: 'TURN_ROLL', stateVersion: { increment: 1 } },
    }),
  ]);
  setLastResult(game.code, null);
  await broadcastGameState(io, game.code);
}

/** Responder a la pregunta activa (solo jugador en turno). */
export function submitAnswer(
  io: SocketIOServer,
  code: string,
  userId: string,
  payload: AnswerPayload,
): Promise<void> {
  return withGameLock(code, () => submitAnswerLocked(io, code, userId, payload));
}

async function submitAnswerLocked(
  io: SocketIOServer,
  code: string,
  userId: string,
  payload: AnswerPayload,
): Promise<void> {
  const key = code.toUpperCase();
  await resolveExpiredLocked(io, key);

  const live = await loadLiveTurn(key);
  if (!live) throw new GameError('NO_ACTIVE_QUESTION', 409, 'No hay pregunta activa');
  const { game, turn, question } = live;
  if (game.status !== 'ACTIVE' || game.pausedAt) {
    throw new GameError('GAME_NOT_ACTIVE', 409, 'La partida no está activa');
  }

  const player = game.players.find((p) => p.userId === userId);
  if (!player || player.id !== game.currentTurnPlayerId || turn.playerId !== player.id) {
    throw new GameError('NOT_YOUR_TURN', 403, 'No es tu turno');
  }
  if (payload.questionId !== question.id) {
    throw new GameError('QUESTION_MISMATCH', 409, 'La pregunta ya no está activa');
  }
  if (!Number.isInteger(payload.optionIndex) || payload.optionIndex < 0 || payload.optionIndex > 3) {
    throw new GameError('INVALID_OPTION', 400, 'Opción no válida');
  }

  const responseMs = Math.max(0, Date.now() - turn.startedAt.getTime());
  if (turn.deadlineAt!.getTime() < Date.now()) {
    await applyResolution(io, game, turn, question, 'TIMEOUT', null, null);
    return;
  }

  const options = Array.isArray(question.translatedOptionsJson)
    ? question.translatedOptionsJson.map(String)
    : (question.optionsJson as string[]);
  const answerGiven = options[payload.optionIndex] ?? null;
  const result: AnswerResult =
    payload.optionIndex === question.correctOptionIndex ? 'CORRECT' : 'INCORRECT';

  await applyResolution(io, game, turn, question, result, answerGiven, responseMs);
}

export function handleHostAction(
  io: SocketIOServer,
  code: string,
  hostUserId: string,
  action: 'start' | 'pause' | 'resume' | 'finish',
) {
  return withGameLock(code, () => handleHostActionLocked(io, code, hostUserId, action));
}

async function handleHostActionLocked(
  io: SocketIOServer,
  code: string,
  hostUserId: string,
  action: 'start' | 'pause' | 'resume' | 'finish',
) {
  const key = code.toUpperCase();
  const state = await applyHostAction(key, hostUserId, action, io);

  if (action === 'start') {
    clearTimer(key);
    setLastResult(key, null);
    await prisma.$transaction(
      state.players.map((p) =>
        prisma.playerStats.upsert({
          where: { userId: p.userId },
          create: { userId: p.userId, gamesPlayed: 1 },
          update: { gamesPlayed: { increment: 1 } },
        }),
      ),
    );
  }

  if (action === 'pause') clearTimer(key);

  if (action === 'resume') {
    await resolveExpiredLocked(io, key);
    // El plazo ha cambiado: el jugador necesita la pregunta con la nueva hora límite.
    const current = state.players.find((p) => p.id === state.currentTurnPlayerId);
    if (current) await sendActiveQuestionToUser(io, key, current.userId);
  }

  if (action === 'start' || action === 'resume') scheduleTurnCheck(io, key);

  if (action === 'finish') {
    clearTimer(key);
    setLastResult(key, null);
  }

  return (await getGameState(key)) ?? state;
}

/** Reenvía la pregunta activa al jugador que se reconecta. */
export async function sendActiveQuestionToUser(
  io: SocketIOServer,
  code: string,
  userId: string,
): Promise<void> {
  const live = await loadLiveTurn(code.toUpperCase());
  if (!live || live.game.currentTurnPlayerId !== live.turn.playerId) return;
  const player = live.game.players.find((p) => p.userId === userId);
  if (!player || player.id !== live.turn.playerId) return;
  const view = toPrivateQuestion(live.turn, live.question, live.turn.isWedge, live.turn.isCenter);
  view.timeSec = live.game.turnTimeSec;
  emitToUser(io, code, userId, 'game:question', view);
  scheduleTimeout(io, code, live.turn.deadlineAt!);
}

/** Marca la desconexión; si no vuelve en unos segundos, pierde el turno. */
export async function handlePlayerDisconnected(
  io: SocketIOServer,
  code: string,
  userId: string,
): Promise<void> {
  const key = code.toUpperCase();
  await setPlayerConnection(key, userId, false, io);
  scheduleTurnCheck(io, key);
}

/** Programa la comprobación de que quien tiene el turno sigue conectado. */
export function scheduleTurnCheck(io: SocketIOServer, code: string): void {
  const key = code.toUpperCase();
  const existing = turnCheckTimers.get(key);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    turnCheckTimers.delete(key);
    void withGameLock(key, () => passTurnIfDisconnected(io, key)).catch((err) =>
      console.warn(`[engine] turno ${key}:`, err),
    );
  }, TURN_GRACE_MS);
  timer.unref?.();
  turnCheckTimers.set(key, timer);
}

async function passTurnIfDisconnected(io: SocketIOServer, key: string): Promise<void> {
  const game = await prisma.game.findUnique({
    where: { code: key },
    include: { players: true },
  });
  if (
    !game ||
    game.status !== 'ACTIVE' ||
    (game.phase !== 'TURN_ROLL' && game.phase !== 'TURN_MOVE')
  ) return;

  const current = game.players.find((p) => p.id === game.currentTurnPlayerId);
  if (!current || current.isConnected) return;
  const next = game.players.find((p) => p.id === nextTurnPlayerId(game, current.id));
  if (!next || next.id === current.id || !next.isConnected) return;

  // Una tirada sin mover se descarta: el siguiente jugador empieza lanzando su dado.
  await prisma.gameTurn.updateMany({
    where: { gameId: game.id, playerId: current.id, phase: 'TURN_MOVE', result: null },
    data: { phase: 'RESOLVED', endedAt: new Date() },
  });
  await prisma.game.update({
    where: { code: key },
    data: {
      phase: 'TURN_ROLL',
      currentTurnPlayerId: next.id,
      stateVersion: { increment: 1 },
    },
  });
  await broadcastGameState(io, key);
}

export function stopAllTimers(): void {
  for (const timer of questionTimers.values()) clearTimeout(timer);
  questionTimers.clear();
  for (const timer of turnCheckTimers.values()) clearTimeout(timer);
  turnCheckTimers.clear();
}
