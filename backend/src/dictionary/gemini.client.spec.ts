import { GeminiClient, outputText } from './gemini.client.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const interaction = (text: string) => ({
  id: 'i1',
  status: 'completed',
  steps: [
    { type: 'user_input', content: [{ type: 'text', text: 'Word: fix up' }] },
    { type: 'model_output', content: [{ type: 'text', text }] },
  ],
});

const SENSE = {
  partOfSpeech: 'phrasal verb',
  meaning: 'sắp xếp, thu xếp',
  example: 'Can you fix up a meeting with the manager?',
  synonyms: ['arrange', 'organise', 'Fix up', 'arrange'],
};

describe('outputText', () => {
  it('reads output_text, then the text of the output steps', () => {
    expect(outputText({ output_text: '{"a":1}' })).toBe('{"a":1}');
    expect(outputText(interaction('{"b":2}'))).toBe('{"b":2}');
    expect(outputText({ outputs: [{ type: 'text', text: '{"c":3}' }] })).toBe('{"c":3}');
    expect(outputText(null)).toBe('');
  });
});

describe('GeminiClient', () => {
  it('is off without a key', () => {
    expect(new GeminiClient(vi.fn(), { apiKey: '', model: 'm' }).enabled).toBe(false);
    expect(new GeminiClient(vi.fn(), { apiKey: 'k', model: 'm' }).enabled).toBe(true);
  });

  it('asks for the sense in the sentence and cleans the answer', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(interaction(JSON.stringify(SENSE))));
    const client = new GeminiClient(fetchFn, { apiKey: 'secret-key', model: 'gemini-3.5-flash-lite' });

    await expect(client.lookup('fix up', 'Could you fix up a time to meet?')).resolves.toEqual({
      partOfSpeech: 'phrasal verb',
      meaning: 'sắp xếp, thu xếp',
      example: 'Can you fix up a meeting with the manager?',
      synonyms: ['arrange', 'organise'],
    });

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'secret-key' });
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      model: 'gemini-3.5-flash-lite',
      store: false,
      input: 'Word: fix up\nSentence: Could you fix up a time to meet?',
      response_format: { mime_type: 'application/json' },
    });
    expect(Object.keys(body.response_format.schema.properties)).not.toContain('phonetic');
  });

  it('never returns a pronunciation, even when Gemini sends one', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json(interaction(JSON.stringify({ ...SENSE, phonetic: '/fɪks ʌp/' }))));
    const client = new GeminiClient(fetchFn, { apiKey: 'k', model: 'm' });

    expect(await client.lookup('fix up', '')).not.toHaveProperty('phonetic');
  });

  it('throws without leaking the key when Gemini fails', async () => {
    const client = (res: Response) => new GeminiClient(vi.fn().mockResolvedValue(res), { apiKey: 'secret-key', model: 'm' });

    await expect(client(json({ error: 'quota' }, 429)).lookup('book', '')).rejects.toThrow('Gemini responded 429');
    await expect(
      client(json({ status: 'failed', errors: [{ code: 'x', message: 'overloaded' }] })).lookup('book', ''),
    ).rejects.toThrow('Gemini failed: overloaded');
    await expect(client(json(interaction('not json'))).lookup('book', '')).rejects.toThrow('did not answer with JSON');
    await expect(client(json(interaction('[1,2]'))).lookup('book', '')).rejects.not.toThrow('secret-key');
  });
});
