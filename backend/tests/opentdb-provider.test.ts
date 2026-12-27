import { afterEach, describe, expect, it, vi } from 'vitest';

const query = {
  categories: ['science'],
  difficulty: 'EASY' as const,
  limit: 2,
};

function response(body: unknown): Response {
  return {
    ok: true,
    json: async () => body,
  } as Response;
}

describe('cliente OpenTDB', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('solicita token, usa encode url3986 y devuelve vacío ante response_code 1', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ response_code: 0, token: 'token-1' }))
      .mockResolvedValueOnce(response({ response_code: 1, results: [] }));
    vi.stubGlobal('fetch', fetchMock);

    const { openTdbProvider } = await import('../src/modules/questions/providers/opentdb.js');
    const pending = openTdbProvider.fetchQuestions(query);
    await vi.advanceTimersByTimeAsync(5_000);
    const questions = await pending;

    expect(questions).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const requestUrl = String(fetchMock.mock.calls[1][0]);
    expect(requestUrl).toContain('/api.php');
    expect(requestUrl).toContain('encode=url3986');
    expect(requestUrl).toContain('token=token-1');
  });

  it('reintenta con un token nuevo cuando OpenTDB responde token inválido', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ response_code: 0, token: 'old-token' }))
      .mockResolvedValueOnce(response({ response_code: 4 }))
      .mockResolvedValueOnce(response({ response_code: 0, token: 'new-token' }))
      .mockResolvedValueOnce(response({ response_code: 1, results: [] }));
    vi.stubGlobal('fetch', fetchMock);

    const { openTdbProvider } = await import('../src/modules/questions/providers/opentdb.js');
    const pending = openTdbProvider.fetchQuestions(query);
    await vi.advanceTimersByTimeAsync(15_000);
    const questions = await pending;

    expect(questions).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(String(fetchMock.mock.calls[3][0])).toContain('token=new-token');
  });

  it('pide un lote menor si no hay suficientes y reutiliza las preguntas sobrantes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
    const results = ['Uno', 'Dos', 'Tres'].map((question) => ({
      type: 'multiple',
      category: 'Science',
      difficulty: 'easy',
      question,
      correct_answer: 'A',
      incorrect_answers: ['B', 'C', 'D'],
    }));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ response_code: 0, token: 'token-1' }))
      .mockResolvedValueOnce(response({ response_code: 1, results: [] }))
      .mockResolvedValueOnce(response({ response_code: 0, results }));
    vi.stubGlobal('fetch', fetchMock);

    const { openTdbProvider } = await import('../src/modules/questions/providers/opentdb.js');
    const pending = openTdbProvider.fetchQuestions({ ...query, limit: 40 });
    await vi.advanceTimersByTimeAsync(10_000);
    const [first] = await pending;
    const excludedHashes = new Set([first.normalizedHash]);
    const [second] = await openTdbProvider.fetchQuestions({ ...query, limit: 40, excludedHashes });

    expect(String(fetchMock.mock.calls[1][0])).toContain('amount=20');
    expect(String(fetchMock.mock.calls[2][0])).toContain('amount=5');
    expect([first.prompt, second.prompt]).toEqual(['Uno', 'Dos']);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
