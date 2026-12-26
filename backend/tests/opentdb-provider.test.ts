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
});
