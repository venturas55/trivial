import { io, type Socket } from 'socket.io-client';
import {
  API_URL,
  type AnswerFeedback,
  type GameState,
  type PrivateQuestionView,
} from './api';

type JoinAck = {
  ok: boolean;
  state?: GameState;
  message?: string;
};

export type GameSocketHandlers = {
  onState: (state: GameState) => void;
  onQuestion: (question: PrivateQuestionView) => void;
  onAnswerResult: (result: AnswerFeedback) => void;
  onError: (message: string) => void;
  onConnection: (connected: boolean) => void;
  onDeleted?: (message: string) => void;
};

/** Buscar una pregunta nueva puede tardar varios segundos según el proveedor. */
const ACK_TIMEOUT_MS = 45_000;

let activeSocket: Socket | null = null;

export function connectGameSocket(
  code: string,
  handlers: GameSocketHandlers,
): () => void {
  const socket = io(API_URL, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });
  activeSocket = socket;

  socket.on('connect', () => {
    handlers.onConnection(true);
    socket.emit('game:join', { code }, (ack: JoinAck) => {
      if (ack?.ok && ack.state) handlers.onState(ack.state);
      else handlers.onError(ack?.message ?? 'No se pudo entrar en la sala');
    });
  });

  socket.on('disconnect', () => handlers.onConnection(false));
  socket.on('game:state', handlers.onState);
  socket.on('game:question', handlers.onQuestion);
  socket.on('game:answer_result', handlers.onAnswerResult);
  socket.on('game:deleted', (payload: { message?: string }) => {
    handlers.onDeleted?.(payload?.message ?? 'La partida ha sido borrada');
  });
  socket.on('game:error', (payload: { message?: string }) => {
    handlers.onError(payload?.message ?? 'Error de sala');
  });
  socket.on('connect_error', (err: Error) => {
    handlers.onConnection(false);
    handlers.onError(
      err.message === 'UNAUTHORIZED'
        ? 'Sesión no válida: inicia sesión de nuevo'
        : 'Sin conexión con el servidor en tiempo real',
    );
  });

  return () => {
    if (activeSocket === socket) activeSocket = null;
    socket.disconnect();
  };
}

function emitWithAck<T extends { ok: boolean; message?: string }>(
  event: string,
  payload: unknown,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!activeSocket?.connected) {
      reject(new Error('Sin conexión en tiempo real'));
      return;
    }
    // Sin límite, un corte de red dejaría los botones bloqueados para siempre.
    activeSocket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err: Error | null, ack: T) => {
      if (err) reject(new Error('El servidor tarda en responder. Inténtalo de nuevo.'));
      else if (ack?.ok) resolve(ack);
      else reject(new Error(ack?.message ?? 'Acción rechazada'));
    });
  });
}

export function emitRoll(): Promise<{ ok: boolean }> {
  return emitWithAck('game:roll', {});
}

export function emitMove(position: number): Promise<{ ok: boolean }> {
  return emitWithAck('game:move', { position });
}

export function emitAnswer(questionId: string, optionIndex: number): Promise<{ ok: boolean }> {
  return emitWithAck('game:answer', { questionId, optionIndex });
}
