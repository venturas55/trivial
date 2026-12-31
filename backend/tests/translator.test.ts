import { expect, it, vi } from 'vitest';
import { Translator } from '@translated/lara';
import { translateQuestion } from '../src/modules/questions/translator.js';

const cache = vi.hoisted(() => ({ findUnique: vi.fn(), upsert: vi.fn() }));
vi.mock('../src/db/prisma.js', () => ({ prisma: { questionTranslation: cache } }));
vi.mock('../src/config/env.js', () => ({
  env: { TRANSLATION_PROVIDER: 'lara', LARA_ACCESS_KEY_ID: 'test', LARA_ACCESS_KEY_SECRET: 'test' },
}));

const question = {
  provider: 'OPENTDB', providerQuestionId: null, normalizedHash: 'test',
  category: 'science', difficulty: 'EASY', prompt: 'Which animal barks?',
  options: ['Dog', 'Bird', 'Cat', 'Fish'], correctAnswer: 'Dog',
} as const;
const input = { ...question, options: [...question.options] };

it('translates one batch and restores shuffled answers from cache', async () => {
  const translate = vi.spyOn(Translator.prototype, 'translate').mockImplementation(async () =>
    ({ translation: ['Animal?', 'Ave', 'Gato', 'Perro', 'Pez'] }) as never);
  const result = await translateQuestion(input, 'es');
  expect(translate).toHaveBeenCalledWith([input.prompt, 'Bird', 'Cat', 'Dog', 'Fish'], 'en-US', 'es-ES');
  expect(result.options[0]).toBe('Perro');
  cache.findUnique.mockResolvedValueOnce(cache.upsert.mock.calls[0][0].create);
  const cached = await translateQuestion({ ...input, options: [...input.options].reverse() }, 'es');
  expect(cached.options).toEqual(['Pez', 'Gato', 'Ave', 'Perro']);
  expect(translate).toHaveBeenCalledTimes(1);
  translate.mockRestore();
});

it('keeps English and skips cache writes when Lara fails', async () => {
  const translate = vi.spyOn(Translator.prototype, 'translate').mockRejectedValue(new Error('private'));
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  cache.upsert.mockClear();
  expect(await translateQuestion(input, 'es')).toMatchObject({ translated: false, options: input.options });
  expect(cache.upsert).not.toHaveBeenCalled();
  expect(warn.mock.calls.flat().join('')).not.toContain('private');
  vi.restoreAllMocks();
});
