import { io } from 'socket.io-client';
import { API_URL, type GameState } from './api';

type JoinAck = {
  ok: boolean;
  state?: GameState;
  message?: string;
};

export function connectGameSocket(
  code: string,
  onState: (state: GameState) => void,
  onError: (message: string) => void,
  onConnection: (connected: boolean) => void,
): () => void {
  const socket = io(API_URL, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    onConnection(true);
    socket.emit('game:join', { code }, (ack: JoinAck) => {
      if (ack?.ok && ack.state) onState(ack.state);
      else onError(ack?.message ?? 'No se pudo entrar en la sala');
    });
  });

  socket.on('disconnect', () => onConnection(false));
  socket.on('game:state', onState);
  socket.on('game:error', (payload: { message?: string }) => {
    onError(payload?.message ?? 'Error de sala');
  });
  socket.on('connect_error', (err: Error) => {
    onConnection(false);
    onError(
      err.message === 'UNAUTHORIZED'
        ? 'Sesión no válida: inicia sesión de nuevo'
        : 'Sin conexión con el servidor en tiempo real',
    );
  });

  return () => socket.disconnect();
}
