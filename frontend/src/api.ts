export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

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
};

export type MeResponse = {
  user: UserProfile;
  stats: PlayerStats;
};

export type InfoResponse = {
  name: string;
  phase: string;
  auth: { googleEnabled: boolean };
  translationProvider: string;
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

export async function logout(): Promise<void> {
  await request('/api/auth/logout', { method: 'POST' });
}
