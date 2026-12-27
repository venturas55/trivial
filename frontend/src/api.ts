// Vacío = mismo origen (/api y /socket.io servidos por el backend o proxy inverso).
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const PUBLIC_URL = (
  import.meta.env.VITE_PUBLIC_URL || window.location.origin
).replace(/\/$/, '');

export type HealthResponse = {
  ok: boolean;
  service: string;
  status: string;
  db?: string;
  timestamp: string;
  version: string;
};

export type UserProfile = {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  createdAt: string;
};

export type PlayerStats = {
  gamesPlayed: number;
  gamesWon: number;
  questionsAnswered: number;
  questionsCorrect: number;
  totalResponseMs: number;
  bestStreak: number;
  wedgesEarned: number;
  fastestCorrectMs: number | null;
  accuracy: number;
  averageResponseMs: number | null;
};

export type CategoryStats = {
  category: string;
  questionsAnswered: number;
  questionsCorrect: number;
};

export type MeResponse = {
  user: UserProfile;
  stats: PlayerStats;
  categoryStats: CategoryStats[];
  curiosities: {
    mostFailedQuestion: {
      prompt: string;
      category: string;
      failures: number;
    } | null;
  };
};

export type HistoryGame = {
  id: string;
  code: string;
  status: string;
  provider: string;
  difficulty: string;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  position: number;
  wedgesMask: number;
  finalPendingMask: number;
  questionsAnswered: number;
  questionsCorrect: number;
  bestStreak: number;
  won: boolean;
};

export type InfoResponse = {
  name: string;
  phase: string;
  auth: { googleEnabled: boolean };
  realtime: string;
  categories: Category[];
  translationProvider: string;
};

export type Category = { id: string; label: string; color: string };

export type GamePlayerState = {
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

export type PublicQuestionView = {
  id: string;
  category: string;
  optionCount: number;
  deadlineAt: string;
  timeSec: number;
  isWedge: boolean;
  isCenter: boolean;
};

export type PrivateQuestionView = PublicQuestionView & {
  prompt: string;
  options: string[];
  language: string;
  translated: boolean;
  diceValue?: number;
  boardPosition?: number;
};

export type AnswerFeedback = {
  questionId: string;
  result: 'CORRECT' | 'INCORRECT' | 'TIMEOUT';
  correctOptionIndex: number | null;
  correctAnswer: string | null;
  responseMs: number | null;
  earnedWedge: boolean;
  clearedCenterCategory: string | null;
  winner: boolean;
  wedgesMask: number;
  finalPendingMask: number;
  rollAgain: boolean;
};

export type PublicTurnState = {
  id: string;
  turnNumber: number;
  playerId: string;
  diceValue: number | null;
  category: string | null;
  deadlineAt: string | null;
  question: PublicQuestionView | null;
  moveOptions: Array<{
    position: number;
    path: number[];
    category: string;
    isWedge: boolean;
    isRollAgain: boolean;
    isCenter: boolean;
  }>;
};

export type PublicAnswerResult = {
  playerId: string;
  category: string;
  result: 'CORRECT' | 'INCORRECT' | 'TIMEOUT';
  correctOptionIndex: number | null;
  responseMs: number | null;
  earnedWedge: boolean;
  clearedCenterCategory: string | null;
  winner: boolean;
  rollAgain: boolean;
  at: string;
};

export type GameState = {
  code: string;
  status: 'LOBBY' | 'ACTIVE' | 'PAUSED' | 'FINISHED' | 'CANCELLED';
  phase: string;
  stateVersion: number;
  serverTime: string;
  hostUserId: string;
  currentTurnPlayerId: string | null;
  winnerPlayerId: string | null;
  pausedAt: string | null;
  currentTurn: PublicTurnState | null;
  lastResult: PublicAnswerResult | null;
  startedAt: string | null;
  endedAt: string | null;
  config: {
    provider: 'THE_TRIVIA_API' | 'OPENTDB';
    difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'RANDOM';
    language: string;
    turnTimeSec: number;
    maxPlayers: number;
    targetWedges: number;
    winCondition: string;
    categories: Category[];
  };
  players: GamePlayerState[];
};

export type GameConfigInput = {
  turnTimeSec: number;
  difficulty: GameState['config']['difficulty'];
  provider: GameState['config']['provider'];
  maxPlayers: number;
  categories: string[];
};

export type ActiveGameSummary = {
  code: string;
  status: 'LOBBY' | 'ACTIVE' | 'PAUSED';
  phase: string;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  isHost: boolean;
  playerCount: number;
};

async function request<T>(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    credentials: 'include',
    ...init,
  });
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await request('/health');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as HealthResponse;
}

export async function fetchInfo(): Promise<InfoResponse> {
  const res = await request('/api/info');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as InfoResponse;
}

export async function fetchMe(): Promise<MeResponse | null> {
  const res = await request('/api/me');
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as MeResponse;
}

export async function fetchHistory(): Promise<HistoryGame[]> {
  const res = await request('/api/me/history');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { games: HistoryGame[] };
  return body.games;
}

export async function fetchMyGames(): Promise<ActiveGameSummary[]> {
  const res = await request('/api/games/mine');
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudieron cargar tus partidas'));
  const body = (await res.json()) as { games: ActiveGameSummary[] };
  return body.games;
}

export async function logout(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST' });
}

export async function createGame(
  config?: Partial<GameConfigInput>,
): Promise<GameState> {
  const res = await request('/api/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config ?? {}),
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo crear la partida'));
  return (await res.json()) as GameState;
}

export async function fetchGame(code: string): Promise<GameState | null> {
  const res = await request(`/api/games/${encodeURIComponent(code)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo cargar la partida'));
  return (await res.json()) as GameState;
}

export async function deleteGame(code: string): Promise<void> {
  const res = await request(`/api/games/${encodeURIComponent(code)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo borrar la partida'));
}

export async function joinGame(code: string): Promise<GameState> {
  const res = await request(`/api/games/${encodeURIComponent(code)}/join`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo unir'));
  return (await res.json()) as GameState;
}

export async function updateGameConfig(
  code: string,
  config: GameConfigInput,
): Promise<GameState> {
  const res = await request(`/api/games/${encodeURIComponent(code)}/config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo actualizar la configuración'));
  return (await res.json()) as GameState;
}

export async function gameAction(
  code: string,
  action: 'start' | 'pause' | 'resume' | 'finish',
): Promise<GameState> {
  const res = await request(`/api/games/${encodeURIComponent(code)}/actions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  if (!res.ok) throw new Error(await errorMessage(res, 'No se pudo ejecutar la acción'));
  return (await res.json()) as GameState;
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string; error?: string };
    return data.message ?? data.error ?? fallback;
  } catch {
    return fallback;
  }
}
