import type { Difficulty, Game, QuestionProvider } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { GameError } from '../games/errors.js';
import { theTriviaApiProvider } from './providers/the-trivia-api.js';
import { openTdbProvider } from './providers/opentdb.js';
import { translateQuestion, type TranslatedQuestion } from './translator.js';
import { isValidMultipleChoice, type NormalizedQuestion } from './types.js';

export type SelectedQuestion = {
  question: NormalizedQuestion;
  translation: TranslatedQuestion;
  options: string[];
  correctOptionIndex: number;
};

function getAdapter(provider: QuestionProvider) {
  if (provider === 'THE_TRIVIA_API') return theTriviaApiProvider;
  if (provider === 'OPENTDB') return openTdbProvider;
  throw new GameError('PROVIDER_NOT_READY', 400, 'Proveedor de preguntas no disponible');
}

/**
 * Obtiene una pregunta válida para la categoría solicitada, sin repetir
 * preguntas ya usadas en la partida (por hash y por ID del proveedor).
 * Aplica traducción al momento con caché y fallback a inglés.
 */
export async function selectQuestion(
  game: Game,
  categoryId: string,
  excludedHashes: Set<string>,
): Promise<SelectedQuestion> {
  const adapter = getAdapter(game.provider);
  const activeCategories = Array.isArray(game.categoriesJson)
    ? game.categoriesJson.map(String)
    : [];
  const allowed = activeCategories.length >= 2 ? activeCategories : undefined;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    // Primeros intentos: categoría y dificultad exactas; luego relaja dificultad
    // y finalmente acepta cualquier categoría activa antes de fallar.
    const difficulty: Difficulty = attempt < 2 ? game.difficulty : 'RANDOM';
    const categories = attempt < 4 ? [categoryId] : (allowed ?? [categoryId]);

    try {
      const batch = await adapter.fetchQuestions({
        categories,
        difficulty,
        limit: 40,
        excludedHashes,
      });
      const candidate = batch.find(
        (q) =>
          isValidMultipleChoice(q) &&
          !excludedHashes.has(q.normalizedHash) &&
          (attempt >= 4 || !allowed || allowed.includes(q.category)),
      );
      if (!candidate) continue;

      const translation = await translateQuestion(candidate, game.language);
      const normalize = (value: string) =>
        value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
      const correctOptionIndex = candidate.options.findIndex(
        (option) => normalize(option) === normalize(candidate.correctAnswer),
      );
      if (correctOptionIndex < 0 || translation.options.length !== candidate.options.length) {
        continue;
      }

      return {
        question: candidate,
        translation,
        options: translation.options,
        correctOptionIndex,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Error al obtener pregunta');
    }
  }

  throw new GameError(
    'QUESTION_UNAVAILABLE',
    503,
    `No se pudo obtener una pregunta nueva: ${lastError?.message ?? 'sin resultados'}`,
  );
}

export async function getUsedHashes(gameId: string): Promise<Set<string>> {
  const used = await prisma.questionUsed.findMany({
    where: { gameId },
    select: { normalizedHash: true },
  });
  return new Set(used.map((row) => row.normalizedHash));
}
