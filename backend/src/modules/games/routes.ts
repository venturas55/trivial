import type { FastifyInstance } from 'fastify';
import type { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { requireAuth } from '../auth/guard.js';
import { handleHostAction, moveTurn, rollTurn, submitAnswer } from './engine.js';
import {
  GameError,
  createGame,
  deleteLobbyGame,
  gameActionSchema,
  gameConfigSchema,
  getGameState,
  joinGame,
  updateGameConfig,
} from './service.js';

type CodeParams = { code: string };

function sendError(reply: import('fastify').FastifyReply, err: unknown) {
  if (err instanceof GameError) {
    return reply.code(err.httpStatus).send({ error: err.code, message: err.message });
  }
  throw err;
}

export async function gameRoutes(
  app: FastifyInstance,
  io: SocketIOServer,
): Promise<void> {
  app.post('/api/games', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = gameConfigSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
      });
    }
    try {
      const state = await createGame(request.user!.id, parsed.data, io);
      return reply.code(201).send(state);
    } catch (err) {
      return sendError(reply, err);
    }
  });

  app.get('/api/games/mine', { preHandler: requireAuth }, async (request) => {
    const participations = await prisma.gamePlayer.findMany({
      where: {
        userId: request.user!.id,
        game: {
          status: { in: ['LOBBY', 'ACTIVE', 'PAUSED'] },
        },
      },
      orderBy: { joinedAt: 'desc' },
      take: 20,
      include: {
        game: {
          select: {
            code: true,
            status: true,
            phase: true,
            createdAt: true,
            startedAt: true,
            endedAt: true,
            players: { select: { id: true } },
          },
        },
      },
    });
    return {
      games: participations.map((p) => ({
        ...p.game,
        isHost: p.isHost,
        playerCount: p.game.players.length,
      })),
    };
  });

  app.get<{ Params: CodeParams }>(
    '/api/games/:code',
    { preHandler: requireAuth },
    async (request, reply) => {
      const state = await getGameState(request.params.code);
      if (!state) {
        return reply.code(404).send({ error: 'GAME_NOT_FOUND' });
      }
      return state;
    },
  );

  app.delete<{ Params: CodeParams }>(
    '/api/games/:code',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        await deleteLobbyGame(request.params.code, request.user!.id, io);
        return reply.code(204).send();
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );

  app.post<{ Params: CodeParams }>(
    '/api/games/:code/join',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        return await joinGame(request.params.code, request.user!.id, io);
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );

  app.patch<{ Params: CodeParams }>(
    '/api/games/:code/config',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = gameConfigSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          details: parsed.error.flatten(),
        });
      }
      try {
        return await updateGameConfig(
          request.params.code,
          request.user!.id,
          parsed.data,
          io,
        );
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );

  app.post<{ Params: CodeParams }>(
    '/api/games/:code/actions',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = gameActionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR' });
      }
      try {
        return await handleHostAction(
          io,
          request.params.code,
          request.user!.id,
          parsed.data.action,
        );
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );

  app.post<{ Params: CodeParams }>(
    '/api/games/:code/roll',
    { preHandler: requireAuth },
    async (request, reply) => {
      try {
        await rollTurn(io, request.params.code, request.user!.id);
        return (await getGameState(request.params.code)) ?? {};
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );

  app.post<{ Params: CodeParams }>(
    '/api/games/:code/answer',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = z
        .object({ questionId: z.string().min(1), optionIndex: z.number().int().min(0).max(3) })
        .safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
      try {
        await submitAnswer(io, request.params.code, request.user!.id, parsed.data);
        return (await getGameState(request.params.code)) ?? {};
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );

  app.post<{ Params: CodeParams }>(
    '/api/games/:code/move',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = z.object({ position: z.number().int().min(0) }).safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
      try {
        await moveTurn(io, request.params.code, request.user!.id, parsed.data.position);
        return (await getGameState(request.params.code)) ?? {};
      } catch (err) {
        return sendError(reply, err);
      }
    },
  );
}
