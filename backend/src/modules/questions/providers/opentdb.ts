import type { Difficulty, QuestionProvider } from '@prisma/client';
import { env } from '../../../config/env.js';
import { CATEGORY_IDS } from '../categories.js';
import {
  hashQuestion,
  shuffleOptions,
  type NormalizedQuestion,
  type ProviderQuery,
  type QuestionProviderAdapter,
} from '../types.js';

/** OpenTDB accepts one numeric category per request. */
export const CANONICAL_TO_OPENTDB: Record<string, number[]> = {
  geography: [22],
  history: [23],
  arts_and_literature: [25],
  science: [17, 18, 19, 30, 31, 32],
  sport_and_leisure: [21],
  entertainment: [9, 10, 11, 12, 13, 14, 15, 16, 20, 24, 26, 27, 28, 29],
};

type OpenTdbQuestion = {
  category?: string;
  type?: string;
  difficulty?: string;
  question?: string;
  correct_answer?: string;
  incorrect_answers?: string[];
};

type OpenTdbResponse = {
  response_code?: number;
  results?: OpenTdbQuestion[];
  token?: string;
};

let sessionToken: string | null = null;
let queue: Promise<void> = Promise.resolve();
let lastRequestAt = 0;

/** OpenTDB responde "sin resultados" si se piden más preguntas de las que tiene. */
const MAX_BATCH = 20;
const MIN_BATCH = 5;

/** Preguntas ya descargadas: evita gastar una petición (5 s de espera) en cada turno. */
const pool = new Map<string, NormalizedQuestion[]>();

function mapDifficulty(value?: string): Exclude<Difficulty, 'RANDOM'> {
  if (value === 'easy') return 'EASY';
  if (value === 'hard') return 'HARD';
  return 'MEDIUM';
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function canonicalCategory(providerCategory: string, requested: string): string {
  const normalized = providerCategory.toLowerCase();
  if (requested === 'science' || requested === 'entertainment') return requested;
  if (normalized.includes('geograph')) return 'geography';
  if (normalized.includes('histor')) return 'history';
  if (normalized.includes('sport')) return 'sport_and_leisure';
  if (normalized.includes('art') || normalized.includes('liter')) return 'arts_and_literature';
  return requested;
}

export function normalizeOpenTdbQuestion(
  raw: OpenTdbQuestion,
  requestedCategory: string,
): NormalizedQuestion | null {
  if (raw.type !== 'multiple') return null;
  const prompt = raw.question ? decode(raw.question).trim() : '';
  const correctAnswer = raw.correct_answer ? decode(raw.correct_answer).trim() : '';
  const incorrect = (raw.incorrect_answers ?? []).map(decode).map((value) => value.trim());
  if (!prompt || !correctAnswer || incorrect.length !== 3) return null;

  const category = canonicalCategory(raw.category ?? '', requestedCategory);
  if (!CATEGORY_IDS.includes(category as (typeof CATEGORY_IDS)[number])) return null;
  return {
    provider: 'OPENTDB' as QuestionProvider,
    providerQuestionId: null,
    normalizedHash: hashQuestion(prompt, correctAnswer),
    category,
    difficulty: mapDifficulty(raw.difficulty),
    prompt,
    correctAnswer,
    options: shuffleOptions([correctAnswer, ...incorrect]),
    rawPayload: raw,
  };
}

async function waitForProviderSlot(): Promise<void> {
  const previous = queue;
  let release!: () => void;
  queue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const remaining = 5_000 - (Date.now() - lastRequestAt);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    lastRequestAt = Date.now();
  } finally {
    release();
  }
}

async function requestJson(url: URL): Promise<OpenTdbResponse> {
  await waitForProviderSlot();
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`OpenTDB HTTP ${response.status}`);
  const body = (await response.json()) as OpenTdbResponse;
  if (typeof body.response_code !== 'number') throw new Error('Respuesta inválida de OpenTDB');
  return body;
}

async function requestSessionToken(): Promise<string> {
  const url = new URL('/api_token.php', `${env.OPENTDB_BASE_URL.replace(/\/+$/, '')}/`);
  url.searchParams.set('command', 'request');
  const body = await requestJson(url);
  if (body.response_code !== 0 || !body.token) {
    throw new Error(`OpenTDB no pudo crear token (response_code=${body.response_code ?? 'n/a'})`);
  }
  sessionToken = body.token;
  return body.token;
}

/** Saca del lote la primera pregunta no usada y guarda el resto para los siguientes turnos. */
function takeFromPool(
  key: string,
  questions: NormalizedQuestion[],
  excluded: Set<string> | undefined,
): NormalizedQuestion | undefined {
  const index = questions.findIndex((q) => !excluded?.has(q.normalizedHash));
  if (index < 0) return undefined;
  pool.set(key, questions.slice(index + 1));
  return questions[index];
}

function pickRandom<T>(items: T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}

async function fetchBatch(
  requestedCategory: string,
  difficulty: Difficulty,
  amount: number,
  token: string,
): Promise<OpenTdbResponse> {
  const categoryIds = CANONICAL_TO_OPENTDB[requestedCategory] ?? [];
  const url = new URL('/api.php', `${env.OPENTDB_BASE_URL.replace(/\/+$/, '')}/`);
  url.searchParams.set('amount', String(amount));
  url.searchParams.set('category', String(pickRandom(categoryIds) ?? 9));
  url.searchParams.set('type', 'multiple');
  url.searchParams.set('encode', 'url3986');
  url.searchParams.set('token', token);
  if (difficulty !== 'RANDOM') url.searchParams.set('difficulty', difficulty.toLowerCase());
  return requestJson(url);
}

export const openTdbProvider: QuestionProviderAdapter = {
  provider: 'OPENTDB',
  async fetchQuestions(query): Promise<NormalizedQuestion[]> {
    const requestedCategory = pickRandom(query.categories) ?? 'entertainment';
    const poolKey = `${requestedCategory}|${query.difficulty}`;
    const stored = pool.get(poolKey) ?? [];
    const ready = takeFromPool(poolKey, stored, query.excludedHashes);
    if (ready) return [ready];

    let amount = Math.min(MAX_BATCH, Math.max(1, query.limit));
    let token = sessionToken ?? (await requestSessionToken());
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const body = await fetchBatch(requestedCategory, query.difficulty, amount, token);
      if (body.response_code === 3 || body.response_code === 4) {
        sessionToken = null;
        token = await requestSessionToken();
        continue;
      }
      if (body.response_code === 5) {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
        continue;
      }
      if (body.response_code === 1) {
        if (amount <= MIN_BATCH) return [];
        amount = MIN_BATCH;
        continue;
      }
      if (body.response_code !== 0 || !Array.isArray(body.results)) {
        throw new Error(`OpenTDB response_code=${body.response_code ?? 'n/a'}`);
      }
      const questions = body.results
        .map((question) => normalizeOpenTdbQuestion(question, requestedCategory))
        .filter((question): question is NormalizedQuestion => question !== null);
      const first = takeFromPool(poolKey, questions, query.excludedHashes);
      return first ? [first] : [];
    }
    throw new Error('OpenTDB mantiene el rate limit; inténtalo de nuevo');
  },
};
