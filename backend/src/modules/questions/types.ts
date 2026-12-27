import crypto from 'node:crypto';
import type { Difficulty, QuestionProvider } from '@prisma/client';

export type NormalizedQuestion = {
  provider: QuestionProvider;
  providerQuestionId: string | null;
  normalizedHash: string;
  category: string;
  difficulty: Exclude<Difficulty, 'RANDOM'>;
  prompt: string;
  correctAnswer: string;
  options: string[];
  rawPayload?: unknown;
};

export type ProviderQuery = {
  categories: string[];
  difficulty: Difficulty;
  limit: number;
  /** Hashes ya usados en la partida; permite reutilizar preguntas guardadas en memoria. */
  excludedHashes?: Set<string>;
};

export type QuestionProviderAdapter = {
  provider: QuestionProvider;
  fetchQuestions(query: ProviderQuery): Promise<NormalizedQuestion[]>;
};

export function normalizeText(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function hashQuestion(prompt: string, correctAnswer: string): string {
  return crypto
    .createHash('sha256')
    .update(`${normalizeText(prompt)}|${normalizeText(correctAnswer)}`)
    .digest('hex');
}

export function shuffleOptions(options: string[]): string[] {
  const result = [...options];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function isValidMultipleChoice(question: NormalizedQuestion): boolean {
  return (
    question.prompt.length > 0 &&
    question.correctAnswer.length > 0 &&
    question.options.length === 4 &&
    new Set(question.options.map(normalizeText)).size === 4 &&
    question.options.some((o) => normalizeText(o) === normalizeText(question.correctAnswer))
  );
}
