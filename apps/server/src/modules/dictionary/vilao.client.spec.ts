import type { FetchFn } from '../../common/fetch.js';
import { VilaoClient } from './vilao.client.js';

describe('VilaoClient timeouts', () => {
  afterEach(() => vi.restoreAllMocks());

  it('allows 45 seconds for translation while keeping word lookups at 15 seconds', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchFn = vi.fn<FetchFn>().mockImplementation(async () => {
      const content = JSON.stringify({ translation: 'Chào bạn!', meaning: 'xin chào', partOfSpeech: '', example: '', synonyms: [] });
      return Response.json({ choices: [{ message: { content } }] });
    });
    const client = new VilaoClient(fetchFn, { apiKey: 'test', model: 'test', baseUrl: 'https://example.com' });

    await expect(client.translate('Hello!')).resolves.toBe('Chào bạn!');
    await client.lookup('hello', '');

    expect(timeout.mock.calls).toEqual([[45_000], [15_000]]);
    expect(fetchFn.mock.calls[0][1]?.signal).toBe(timeout.mock.results[0].value);
    expect(fetchFn.mock.calls[1][1]?.signal).toBe(timeout.mock.results[1].value);
  });
});
