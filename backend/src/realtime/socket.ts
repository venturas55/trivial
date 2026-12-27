import type { FastifyInstance } from 'fastify';
import { Server as SocketIOServer } from 'socket.io';
import type { User } from '@prisma/client';
import { allowedOrigins } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  getUserBySessionToken,
  SESSION_COOKIE,
} from '../modules/auth/session.js';
import {
  handlePlayerDisconnected,
  moveTurn,
  resolveExpired,
  rollTurn,
  scheduleTurnCheck,
  sendActiveQuestionToUser,
  submitAnswer,
} from '../modules/games/engine.js';
import {
  GameError,
  broadcastGameState,
  getGameState,
  setPlayerConnection,
} from '../modules/games/service.js';

function parseCookies(header?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value.join('='));
    } catch {
      result[key] = value.join('=');
    }
  }
  return result;
}

type JoinPayload = { code?: string };
type Ack = (response: {
  ok: boolean;
  state?: unknown;
  error?: string;
  message?: string;
}) => void;

function errorPayload(err: unknown): { error: string; message: string } {
  if (err instanceof GameError) {
    return { error: err.code, message: err.message };
  }
  return { error: 'INTERNAL_ERROR', message: 'Error interno de sala' };
}

function notJoined(): GameError {
  return new GameError('NOT_JOINED', 409, 'Aún no has entrado en la sala; espera un momento');
}

export function createRealtime(app: FastifyInstance): SocketIOServer {
  const io = new SocketIOServer(app.server, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const user = await getUserBySessionToken(prisma, cookies[SESSION_COOKIE]);
      if (!user) return next(new Error('UNAUTHORIZED'));
      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('AUTH_ERROR'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as User;
    let joinedCode: string | null = null;

    socket.on('game:join', async (payload: JoinPayload, ack?: Ack) => {
      try {
        const code = (payload?.code ?? '').trim().toUpperCase();
        if (!code) throw new GameError('INVALID_CODE', 400, 'Código vacío');

        const game = await getGameState(code);
        if (!game) throw new GameError('GAME_NOT_FOUND', 404, 'Partida no encontrada');
        if (!game.players.some((p) => p.userId === user.id)) {
          throw new GameError('NOT_A_PLAYER', 403, 'No perteneces a esta partida');
        }

        await socket.join(`game:${code}`);
        joinedCode = code;
        await setPlayerConnection(code, user.id, true);
        const state = (await getGameState(code))!;
        ack?.({ ok: true, state });
        await broadcastGameState(io, code);
        // Recupera temporizadores perdidos (reinicio) y turnos de jugadores ausentes.
        await resolveExpired(io, code);
        await sendActiveQuestionToUser(io, code, user.id);
        scheduleTurnCheck(io, code);
      } catch (err) {
        const payload = errorPayload(err);
        ack?.({ ok: false, ...payload });
        socket.emit('game:error', payload);
      }
    });

    socket.on('game:roll', async (_payload: unknown, ack?: Ack) => {
      try {
        if (!joinedCode) throw notJoined();
        await rollTurn(io, joinedCode, user.id);
        ack?.({ ok: true });
      } catch (err) {
        const payload = errorPayload(err);
        ack?.({ ok: false, ...payload });
        socket.emit('game:error', payload);
      }
    });

    socket.on('game:move', async (payload: { position?: number }, ack?: Ack) => {
      try {
        if (!joinedCode) throw notJoined();
        await moveTurn(io, joinedCode, user.id, Number(payload?.position));
        ack?.({ ok: true });
      } catch (err) {
        const payload = errorPayload(err);
        ack?.({ ok: false, ...payload });
        socket.emit('game:error', payload);
      }
    });

    socket.on(
      'game:answer',
      async (payload: { questionId?: string; optionIndex?: number }, ack?: Ack) => {
        try {
          if (!joinedCode) throw notJoined();
          await submitAnswer(io, joinedCode, user.id, {
            questionId: payload?.questionId ?? '',
            optionIndex: Number(payload?.optionIndex),
          });
          ack?.({ ok: true });
        } catch (err) {
          const payload = errorPayload(err);
          ack?.({ ok: false, ...payload });
          socket.emit('game:error', payload);
        }
      },
    );

    socket.on('disconnect', async () => {
      if (!joinedCode) return;
      const room = io.sockets.adapter.rooms.get(`game:${joinedCode}`);
      const stillConnected = room
        ? [...room].some(
            (id) => (io.sockets.sockets.get(id)?.data.user as User | undefined)?.id === user.id,
          )
        : false;
      if (!stillConnected) {
        await handlePlayerDisconnected(io, joinedCode, user.id).catch((err) =>
          console.warn('[socket] desconexión:', err),
        );
      }
    });
  });

  return io;
}
