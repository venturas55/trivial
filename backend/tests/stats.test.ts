import { describe, expect, it } from 'vitest';
import {
  categoryAccuracy,
  mostFailedCategory,
  summarizeStats,
} from '../src/modules/users/stats.js';

describe('agregación de estadísticas de perfil', () => {
  it('calcula acierto y tiempo medio usando respuestas reales', () => {
    const summary = summarizeStats({
      gamesPlayed: 3,
      gamesWon: 1,
      questionsAnswered: 8,
      questionsCorrect: 5,
      totalResponseMs: 12_345,
      bestStreak: 4,
      wedgesEarned: 2,
      fastestCorrectMs: 640,
    });

    expect(summary.accuracy).toBe(0.625);
    expect(summary.averageResponseMs).toBe(1543);
    expect(summary.gamesWon).toBe(1);
  });

  it('evita divisiones inválidas cuando no hay respuestas', () => {
    const summary = summarizeStats({
      gamesPlayed: 0,
      gamesWon: 0,
      questionsAnswered: 0,
      questionsCorrect: 0,
      totalResponseMs: 0,
      bestStreak: 0,
      wedgesEarned: 0,
      fastestCorrectMs: null,
    });

    expect(summary.accuracy).toBe(0);
    expect(summary.averageResponseMs).toBeNull();
  });

  it('encuentra la categoría con menor porcentaje de acierto', () => {
    const categories = [
      { category: 'science', questionsAnswered: 4, questionsCorrect: 3 },
      { category: 'history', questionsAnswered: 3, questionsCorrect: 0 },
      { category: 'geography', questionsAnswered: 0, questionsCorrect: 0 },
    ];

    expect(categoryAccuracy(categories[0])).toBe(0.75);
    expect(mostFailedCategory(categories)?.category).toBe('history');
  });
});
