import crypto from 'node:crypto';
import type { Server as SocketIOServer } from 'socket.io';
import { Prisma, type Difficulty, type Game, type GameStatus, type QuestionProvider } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import {
  CATEGORIES,
  CATEGORY_IDS,
  PLAYER_COLORS,
  allCategoriesMask,
  type CategoryId,
} from '../questions/categories.js';
import { CENTER_POSITION, hasWedge, reachableMoves } from './board.js';
import type { PublicAnswerResult, PublicTurnState } from './types.js';

export { GameError } from './errors.js';
import { GameError } from './errors.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomGameCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

async function generateUniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = randomGameCode();
    const exists = await prisma.game.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  throw new GameError('CODE_GENERATION_FAILED', 500, 'No se pudo generar código');
}

const categoryIdSchema = z
  .string()
  .refine((id): id is CategoryId => CATEGORY_IDS.includes(id as CategoryId), {
    message: 'Categoría no válida',
  });

export const gameConfigSchema = z.object({
  turnTimeSec: z.number().int().min(10).max(120).default(25),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'RANDOM']).default('RANDOM'),
  provider: z.enum(['THE_TRIVIA_API', 'OPENTDB']).default('THE_TRIVIA_API'),
  maxPlayers: z.number().int().min(2).max(6).default(6),
  categories: z
    .array(categoryIdSchema)
    .min(2)
    .max(CATEGORIES.length)
    .default([...CATEGORY_IDS]),
});

export const gameActionSchema = z.object({
  action: z.enum(['start', 'pause', 'resume', 'finish']),
});

export type GameConfigInput = z.infer<typeof gameConfigSchema>;

export type PublicPlayerState = {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  seatOrder: number;
  color: string;
  isHost: boolean;
  isConnected: boolean;
  boardPosition: number;
  wedgesMask: number;
  finalPendingMask: number;
  questionsAnswered: number;
  questionsCorrect: number;
  bestStreak: number;
};

export type PublicGameState = {
  code: string;
  status: GameStatus;
  phase: string;
  stateVersion: number;
  /** Hora del servidor: permite al cliente corregir un reloj desajustado. */
  serverTime: string;
  hostUserId: string;
  currentTurnPlayerId: string | null;
  winnerPlayerId: string | null;
  pausedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  currentTurn: PublicTurnState | null;
  lastResult: PublicAnswerResult | null;
  config: {
    provider: QuestionProvider;
    difficulty: Difficulty;
    language: string;
    turnTimeSec: number;
    maxPlayers: number;
    targetWedges: number;
    winCondition: string;
    categories: Array<{ id: string; label: string; color: string }>;
  };
  players: PublicPlayerState[];
};

function readCategories(game: Game): CategoryId[] {
  const raw = game.categoriesJson;
  if (Array.isArray(raw)) {
    const valid = raw.filter(
      (id): id is CategoryId =>
        typeof id === 'string' && CATEGORY_IDS.includes(id as CategoryId),
    );
    if (valid.length >= 2) return valid;
  }
  return [...CATEGORY_IDS];
}

export function serializeGame(
  game: Game & {
    players: Array<import('@prisma/client').GamePlayer>;
    turns?: Array<import('@prisma/client').GameTurn>;
  },
  extras?: {
    currentTurn?: PublicTurnState | null;
    lastResult?: PublicAnswerResult | null;
  },
): PublicGameState {
  const categories = readCategories(game);
  const activeTurn = game.turns?.[0] ?? null;
  const activePlayer = activeTurn
    ? game.players.find((player) => player.id === activeTurn.playerId)
    : null;
  const question =
    activeTurn?.questionId && activeTurn.deadlineAt && activeTurn.result === null
      ? {
          id: activeTurn.questionId,
          category: activeTurn.category ?? categories[0],
          optionCount: 4,
          deadlineAt: activeTurn.deadlineAt.toISOString(),
          timeSec: game.turnTimeSec,
          isWedge: activeTurn.isWedge,
          isCenter: activeTurn.isCenter,
        }
      : null;

  return {
    code: game.code,
    status: game.status,
    phase: game.phase,
    stateVersion: game.stateVersion,
    serverTime: new Date().toISOString(),
    hostUserId: game.hostUserId,
    currentTurnPlayerId: game.currentTurnPlayerId,
    winnerPlayerId: game.winnerPlayerId,
    pausedAt: game.pausedAt?.toISOString() ?? null,
    startedAt: game.startedAt?.toISOString() ?? null,
    endedAt: game.endedAt?.toISOString() ?? null,
    currentTurn: extras?.currentTurn ?? (activeTurn
      ? {
          id: activeTurn.id,
          turnNumber: activeTurn.turnNumber,
          playerId: activeTurn.playerId,
          diceValue: activeTurn.diceValue,
          category: activeTurn.category,
          deadlineAt: activeTurn.deadlineAt?.toISOString() ?? null,
          question,
          moveOptions:
            activeTurn.phase === 'TURN_MOVE' && activePlayer && activeTurn.diceValue
              ? reachableMoves(activePlayer.boardPosition, activeTurn.diceValue, categories)
                  .filter(
                    (option) =>
                      !option.tile.isCenter ||
                      (activePlayer.wedgesMask & ((1 << categories.length) - 1)) ===
                        (1 << categories.length) - 1,
                  )
                  .map((option) => ({
                position: option.position,
                path: option.path,
                category: option.tile.categoryId,
                isWedge:
                  option.tile.isWedge &&
                  !hasWedge(activePlayer.wedgesMask, option.tile.categoryIndex),
                isRollAgain: option.tile.isRollAgain,
                isCenter: Boolean(option.tile.isCenter),
                  }))
              : [],
        }
      : null),
    lastResult: extras?.lastResult ?? null,
    config: {
      provider: game.provider,
      difficulty: game.difficulty,
      language: game.language,
      turnTimeSec: game.turnTimeSec,
      maxPlayers: game.maxPlayers,
      targetWedges: game.targetWedges,
      winCondition: game.winCondition,
      categories: categories.map((id) =>
        CATEGORIES.find((c) => c.id === id)!,
      ),
    },
    players: [...game.players]
      .sort((a, b) => a.seatOrder - b.seatOrder)
      .map((p) => ({
        id: p.id,
        userId: p.userId,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        seatOrder: p.seatOrder,
        color: p.color,
        isHost: p.isHost,
        isConnected: p.isConnected,
        boardPosition: p.boardPosition,
        wedgesMask: p.wedgesMask,
        finalPendingMask: p.finalPendingMask,
        questionsAnswered: p.questionsAnswered,
        questionsCorrect: p.questionsCorrect,
        bestStreak: p.bestStreak,
      })),
  };
}

const stateInclude = {
  players: true,
  turns: { orderBy: { turnNumber: 'desc' as const }, take: 1 },
} as const;

const lastResults = new Map<string, PublicAnswerResult>();

export function setLastResult(code: string, result: PublicAnswerResult | null): void {
  const key = code.toUpperCase();
  if (result) lastResults.set(key, result);
  else lastResults.delete(key);
}

export function getLastResult(code: string): PublicAnswerResult | null {
  return lastResults.get(code.toUpperCase()) ?? null;
}

export async function getGameState(code: string): Promise<PublicGameState | null> {
  const game = await prisma.game.findUnique({
    where: { code: code.toUpperCase() },
    include: stateInclude,
  });
  return game ? serializeGame(game, { lastResult: getLastResult(game.code) }) : null;
}

async function bumpVersion(code: string): Promise<void> {
  await prisma.game.update({
    where: { code },
    data: { stateVersion: { increment: 1 } },
  });
}

export async function broadcastGameState(
  io: SocketIOServer,
  code: string,
): Promise<void> {
  const state = await getGameState(code);
  if (state) io.to(`game:${code}`).emit('game:state', state);
}

export async function createGame(
  hostUserId: string,
  input: GameConfigInput,
  io?: SocketIOServer,
): Promise<PublicGameState> {
  const user = await prisma.user.findUnique({ where: { id: hostUserId } });
  if (!user) throw new GameError('USER_NOT_FOUND', 404, 'Usuario no encontrado');

  const categories = [...new Set(input.categories)];
  const code = await generateUniqueCode();

  const game = await prisma.game.create({
    data: {
      code,
      hostUserId,
      provider: input.provider,
      difficulty: input.difficulty,
      turnTimeSec: input.turnTimeSec,
      maxPlayers: input.maxPlayers,
      categoriesJson: categories,
      targetWedges: categories.length,
      winCondition: 'WEDGES_AND_CENTER',
      players: {
        create: {
          userId: hostUserId,
          displayName: user.name,
          avatarUrl: user.avatarUrl,
          seatOrder: 0,
          color: PLAYER_COLORS[0],
          isHost: true,
          boardPosition: CENTER_POSITION,
          finalPendingMask: allCategoriesMask(categories.length),
        },
      },
    },
    include: stateInclude,
  });

  const state = serializeGame(game);
  if (io) io.to(`game:${code}`).emit('game:state', state);
  return state;
}

export async function joinGame(
  code: string,
  userId: string,
  io?: SocketIOServer,
): Promise<PublicGameState> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await tryJoinGame(code, userId, io);
    } catch (err) {
      // P2002: dos jugadores han escaneado el QR a la vez y chocan por el mismo asiento.
      if ((err as { code?: string }).code !== 'P2002' || attempt >= 8) throw err;
    }
  }
}

async function tryJoinGame(
  code: string,
  userId: string,
  io?: SocketIOServer,
): Promise<PublicGameState> {
  const normalized = code.toUpperCase();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new GameError('USER_NOT_FOUND', 404, 'Usuario no encontrado');

  const game = await prisma.game.findUnique({
    where: { code: normalized },
    include: stateInclude,
  });
  if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');

  const existing = game.players.find((p) => p.userId === userId);
  if (existing) {
    if (!existing.isConnected) {
      await prisma.gamePlayer.update({
        where: { id: existing.id },
        data: { isConnected: true, lastSeenAt: new Date() },
      });
      await bumpVersion(normalized);
      if (io) await broadcastGameState(io, normalized);
    }
    return (await getGameState(normalized))!;
  }

  if (game.status !== 'LOBBY') {
    throw new GameError('GAME_NOT_JOINABLE', 409, 'La partida ya ha comenzado');
  }
  if (game.players.length >= game.maxPlayers) {
    throw new GameError('GAME_FULL', 409, 'La partida está completa');
  }

  const seatOrder = game.players.length;
  await prisma.gamePlayer.create({
    data: {
      gameId: game.id,
      userId,
      displayName: user.name,
      avatarUrl: user.avatarUrl,
      seatOrder,
      color: PLAYER_COLORS[seatOrder % PLAYER_COLORS.length],
      isHost: false,
      boardPosition: CENTER_POSITION,
      finalPendingMask: allCategoriesMask(readCategories(game).length),
    },
  });
  await bumpVersion(normalized);
  if (io) await broadcastGameState(io, normalized);

  return (await getGameState(normalized))!;
}

export async function updateGameConfig(
  code: string,
  hostUserId: string,
  input: GameConfigInput,
  io?: SocketIOServer,
): Promise<PublicGameState> {
  const normalized = code.toUpperCase();
  const game = await prisma.game.findUnique({
    where: { code: normalized },
    include: stateInclude,
  });
  if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');
  if (game.hostUserId !== hostUserId) {
    throw new GameError('FORBIDDEN', 403, 'Solo el anfitrión puede configurar');
  }
  if (game.status !== 'LOBBY') {
    throw new GameError('CONFIG_LOCKED', 409, 'Solo se puede configurar en sala de espera');
  }

  const categories = [...new Set(input.categories)];
  if (input.maxPlayers < game.players.length) {
    throw new GameError('MAX_PLAYERS_TOO_LOW', 400, 'Hay más jugadores conectados');
  }

  await prisma.$transaction([
    prisma.game.update({
      where: { code: normalized },
      data: {
        provider: input.provider,
        difficulty: input.difficulty,
        turnTimeSec: input.turnTimeSec,
        maxPlayers: input.maxPlayers,
        categoriesJson: categories,
        targetWedges: categories.length,
        stateVersion: { increment: 1 },
      },
    }),
    prisma.gamePlayer.updateMany({
      where: { gameId: game.id },
      data: { finalPendingMask: allCategoriesMask(categories.length) },
    }),
  ]);

  if (io) await broadcastGameState(io, normalized);
  return (await getGameState(normalized))!;
}

export async function applyHostAction(
  code: string,
  hostUserId: string,
  action: 'start' | 'pause' | 'resume' | 'finish',
  io?: SocketIOServer,
): Promise<PublicGameState> {
  const normalized = code.toUpperCase();
  const game = await prisma.game.findUnique({
    where: { code: normalized },
    include: stateInclude,
  });
  if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');
  if (game.hostUserId !== hostUserId) {
    throw new GameError('FORBIDDEN', 403, 'Solo el anfitrión puede controlar la partida');
  }

  const now = new Date();
  let data: Prisma.GameUpdateInput = {};

  switch (action) {
    case 'start': {
      if (game.status !== 'LOBBY') {
        throw new GameError('INVALID_TRANSITION', 409, 'La partida ya está iniciada');
      }
      if (game.players.length < 2) {
        throw new GameError('MIN_PLAYERS_REQUIRED', 400, 'Se necesitan al menos 2 jugadores');
      }
      const first = [...game.players].sort((a, b) => a.seatOrder - b.seatOrder)[0];
      data = {
        status: 'ACTIVE',
        phase: 'TURN_ROLL',
        currentTurnPlayerId: first.id,
        startedAt: now,
      };
      break;
    }
    case 'pause': {
      if (game.status !== 'ACTIVE') {
        throw new GameError('INVALID_TRANSITION', 409, 'Solo se puede pausar una partida activa');
      }
      data = { status: 'PAUSED', pausedAt: now };
      break;
    }
    case 'resume': {
      if (game.status !== 'PAUSED') {
        throw new GameError('INVALID_TRANSITION', 409, 'La partida no está pausada');
      }
      // Desplaza la pregunta activa el tiempo que ha durado la pausa.
      if (game.pausedAt && game.currentQuestionId) {
        const pausedMs = now.getTime() - game.pausedAt.getTime();
        const activeTurn = await prisma.gameTurn.findFirst({
          where: { gameId: game.id, questionId: game.currentQuestionId, result: null },
        });
        if (activeTurn?.deadlineAt) {
          await prisma.gameTurn.update({
            where: { id: activeTurn.id },
            data: {
              startedAt: new Date(activeTurn.startedAt.getTime() + pausedMs),
              deadlineAt: new Date(activeTurn.deadlineAt.getTime() + pausedMs),
            },
          });
        }
      }
      data = { status: 'ACTIVE', pausedAt: null };
      break;
    }
    case 'finish': {
      if (game.status === 'FINISHED' || game.status === 'CANCELLED') {
        throw new GameError('INVALID_TRANSITION', 409, 'La partida ya ha finalizado');
      }
      data = { status: 'FINISHED', phase: 'GAME_OVER', endedAt: now };
      break;
    }
  }

  await prisma.game.update({
    where: { code: normalized },
    data: { ...data, stateVersion: { increment: 1 } },
  });
  if (io) await broadcastGameState(io, normalized);
  return (await getGameState(normalized))!;
}

export async function deleteLobbyGame(
  code: string,
  hostUserId: string,
  io?: SocketIOServer,
): Promise<void> {
  const normalized = code.toUpperCase();
  const game = await prisma.game.findUnique({
    where: { code: normalized },
    select: { id: true, hostUserId: true, status: true },
  });
  if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');
  if (game.hostUserId !== hostUserId) {
    throw new GameError('FORBIDDEN', 403, 'Solo el anfitrión puede borrar la partida');
  }
  if (game.status !== 'LOBBY') {
    throw new GameError('INVALID_TRANSITION', 409, 'Solo se pueden borrar partidas en sala de espera');
  }

  await prisma.game.delete({ where: { id: game.id } });
  io?.to(`game:${normalized}`).emit('game:deleted', {
    message: 'El anfitrión ha borrado la partida',
  });
}

/** Tras un reinicio no hay sockets: cada jugador vuelve a marcarse al reconectar. */
export async function resetConnections(): Promise<void> {
  await prisma.gamePlayer.updateMany({
    where: { isConnected: true, game: { status: { in: ['LOBBY', 'ACTIVE', 'PAUSED'] } } },
    data: { isConnected: false },
  });
}

export async function setPlayerConnection(
  code: string,
  userId: string,
  connected: boolean,
  io?: SocketIOServer,
): Promise<void> {
  const result = await prisma.gamePlayer.updateMany({
    where: {
      game: { code: code.toUpperCase() },
      userId,
    },
    data: { isConnected: connected, lastSeenAt: new Date() },
  });
  if (result.count > 0) {
    await bumpVersion(code.toUpperCase());
    if (io) await broadcastGameState(io, code.toUpperCase());
  }
}
