import type { Difficulty, QuestionProvider } from '@prisma/client';
import { CATEGORY_IDS } from '../categories.js';
import {
  hashQuestion,
  shuffleOptions,
  type NormalizedQuestion,
  type ProviderQuery,
  type QuestionProviderAdapter,
} from '../types.js';

const BASE_URL = 'https://the-trivia-api.com/v2/questions';

/** Mapeo de las 10 categorías de The Trivia API a las 6 canónicas del tablero. */
export const PROVIDER_CATEGORY_MAP: Record<string, string> = {
  geography: 'geography',
  history: 'history',
  arts_and_literature: 'arts_and_literature',
  science: 'science',
  sport_and_leisure: 'sport_and_leisure',
  film_and_tv: 'entertainment',
  music: 'entertainment',
  food_and_drink: 'entertainment',
  society_and_culture: 'entertainment',
  general_knowledge: 'entertainment',
};

/** Categorías de The Trivia API que alimentan cada categoría canónica. */
export const CANONICAL_TO_PROVIDER: Record<string, string[]> = {
  geography: ['geography'],
  history: ['history'],
  arts_and_literature: ['arts_and_literature'],
  science: ['science'],
  sport_and_leisure: ['sport_and_leisure'],
  entertainment: ['film_and_tv', 'music', 'food_and_drink', 'society_and_culture', 'general_knowledge'],
};

type TriviaApiQuestion = {
  id?: string;
  category?: string;
  difficulty?: string;
  type?: string;
  question?: { text?: string };
  correctAnswer?: string;
  incorrectAnswers?: string[];
};

function mapDifficulty(value?: string): Exclude<Difficulty, 'RANDOM'> {
  if (value === 'easy') return 'EASY';
  if (value === 'hard') return 'HARD';
  return 'MEDIUM';
}

export function normalizeTriviaApiQuestion(raw: TriviaApiQuestion): NormalizedQuestion | null {
  if (raw.type && raw.type !== 'text_choice') return null;
  const prompt = raw.question?.text?.trim();
  const correctAnswer = raw.correctAnswer?.trim();
  const incorrect = (raw.incorrectAnswers ?? []).map((v) => v.trim()).filter(Boolean);
  const category = raw.category ? PROVIDER_CATEGORY_MAP[raw.category] : undefined;
  if (!prompt || !correctAnswer || incorrect.length !== 3 || !category) return null;
  if (!CATEGORY_IDS.includes(category as (typeof CATEGORY_IDS)[number])) return null;

  const options = shuffleOptions([correctAnswer, ...incorrect]);
  return {
    provider: 'THE_TRIVIA_API' as QuestionProvider,
    providerQuestionId: raw.id ?? null,
    normalizedHash: hashQuestion(prompt, correctAnswer),
    category,
    difficulty: mapDifficulty(raw.difficulty),
    prompt,
    correctAnswer,
    options,
    rawPayload: raw,
  };
}

export const theTriviaApiProvider: QuestionProviderAdapter = {
  provider: 'THE_TRIVIA_API',
  async fetchQuestions(query: ProviderQuery): Promise<NormalizedQuestion[]> {
    const url = new URL(BASE_URL);
    url.searchParams.set('limit', String(Math.min(50, Math.max(1, query.limit))));
    const difficulties =
      query.difficulty === 'RANDOM'
        ? ['easy', 'medium', 'hard']
        : [query.difficulty.toLowerCase()];
    url.searchParams.set('difficulties', difficulties.join(','));
    const providerCategories = query.categories.flatMap((id) => CANONICAL_TO_PROVIDER[id] ?? []);
    if (providerCategories.length > 0) {
      url.searchParams.set('categories', [...new Set(providerCategories)].join(','));
    }

    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`The Trivia API HTTP ${response.status}`);
        const body = (await response.json()) as TriviaApiQuestion[];
        if (!Array.isArray(body)) throw new Error('Respuesta inválida de The Trivia API');
        return body
          .map(normalizeTriviaApiQuestion)
          .filter((q): q is NormalizedQuestion => q !== null);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Error desconocido');
      }
    }
    throw new Error(`No se pudo consultar The Trivia API: ${lastError?.message ?? 'error'}`);
  },
};
