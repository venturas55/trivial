import { describe, expect, it } from 'vitest';
import { normalizeOpenTdbQuestion } from '../src/modules/questions/providers/opentdb.js';
import { isValidMultipleChoice } from '../src/modules/questions/types.js';

describe('normalización de OpenTDB', () => {
  it('decodifica URL3986 y conserva cuatro opciones', () => {
    const question = normalizeOpenTdbQuestion(
      {
        type: 'multiple',
        category: 'Science: Computers',
        difficulty: 'easy',
        question: 'What%20is%202%20%2B%202%3F',
        correct_answer: '4',
        incorrect_answers: ['3', '5', '22'],
      },
      'science',
    );
    expect(question?.prompt).toBe('What is 2 + 2?');
    expect(question?.provider).toBe('OPENTDB');
    expect(question?.options).toHaveLength(4);
    expect(isValidMultipleChoice(question!)).toBe(true);
  });

  it('descarta preguntas booleanas', () => {
    expect(
      normalizeOpenTdbQuestion(
        {
          type: 'boolean',
          question: 'Is this true?',
          correct_answer: 'True',
          incorrect_answers: ['False'],
        },
        'science',
      ),
    ).toBeNull();
  });
});
