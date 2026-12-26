import { describe, expect, it } from 'vitest';
import { normalizeTriviaApiQuestion } from '../src/modules/questions/providers/the-trivia-api.js';
import {
  hashQuestion,
  isValidMultipleChoice,
  normalizeText,
} from '../src/modules/questions/types.js';

describe('normalización de The Trivia API', () => {
  it('normaliza pregunta de opción múltiple a las 6 categorías canónicas', () => {
    const q = normalizeTriviaApiQuestion({
      id: 'abc-1',
      category: 'science',
      difficulty: 'medium',
      type: 'text_choice',
      question: { text: ' ¿Cuál es el símbolo del oro? ' },
      correctAnswer: 'Au',
      incorrectAnswers: ['Ag', 'Fe', 'Pb'],
    });
    expect(q).not.toBeNull();
    expect(q!.category).toBe('science');
    expect(q!.difficulty).toBe('MEDIUM');
    expect(q!.options).toHaveLength(4);
    expect(q!.options).toContain('Au');
    expect(isValidMultipleChoice(q!)).toBe(true);
  });

  it('mapea categorías auxiliares a Entretenimiento', () => {
    const q = normalizeTriviaApiQuestion({
      id: 'abc-2',
      category: 'film_and_tv',
      difficulty: 'easy',
      question: { text: 'Pregunta de cine' },
      correctAnswer: 'A',
      incorrectAnswers: ['B', 'C', 'D'],
    });
    expect(q?.category).toBe('entertainment');
    expect(q?.difficulty).toBe('EASY');
  });

  it('descarta tipos no soportados o respuestas incompletas', () => {
    expect(
      normalizeTriviaApiQuestion({
        type: 'boolean',
        category: 'science',
        question: { text: 'Cierto o falso' },
        correctAnswer: 'True',
        incorrectAnswers: ['False'],
      }),
    ).toBeNull();
    expect(
      normalizeTriviaApiQuestion({
        category: 'desconocida',
        question: { text: 'X' },
        correctAnswer: 'A',
        incorrectAnswers: ['B', 'C', 'D'],
      }),
    ).toBeNull();
  });

  it('genera hashes estables para dedupe ignorando espacios y mayúsculas', () => {
    expect(normalizeText('  Hola   MUNDO ')).toBe('hola mundo');
    expect(hashQuestion('¿Capital de España?', 'Madrid')).toBe(
      hashQuestion('  ¿capital   de españa?  ', 'madrid '),
    );
    expect(hashQuestion('A', 'B')).not.toBe(hashQuestion('A', 'C'));
  });
});
