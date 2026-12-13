import { distinctWords, FreeDictionaryClient } from './free-dictionary.client.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const audio = (word: string, accent: string) => `https://api.dictionaryapi.dev/media/pronunciations/en/${word}-${accent}.mp3`;

/** Trimmed answers of the real services. */
const FREE_DICTIONARY: Record<string, unknown> = {
  fix: [
    {
      phonetic: '/ˈfɪks/',
      phonetics: [{ text: '/ˈfɪks/', audio: audio('fix', 'us') }],
      meanings: [
        { partOfSpeech: 'noun', synonyms: [], definitions: [{ definition: 'A repair.' }] },
        {
          partOfSpeech: 'verb',
          synonyms: ['mend'],
          definitions: [{ definition: 'To repair.', example: 'Can you fix my bike?', synonyms: ['repair'] }],
        },
      ],
    },
  ],
  up: [
    {
      phonetic: '/ap/',
      phonetics: [
        { text: '/ap/', audio: audio('up', 'au') },
        { text: '/ʌp/', audio: audio('up', 'us') },
      ],
      meanings: [],
    },
  ],
};

function fakeFetch(options: { datamuse?: Record<string, unknown>; down?: RegExp } = {}) {
  return vi.fn(async (url: string) => {
    if (options.down?.test(url)) return json({ message: 'down' }, 500);
    if (url.startsWith('https://api.dictionaryapi.dev/')) {
      const word = decodeURIComponent(url.split('/').pop() ?? '');
      return word in FREE_DICTIONARY ? json(FREE_DICTIONARY[word]) : json({ title: 'No Definitions Found' }, 404);
    }
    const params = new URL(url).searchParams;
    const key = params.get('sp') ? `sp:${params.get('sp')}` : `ml:${params.get('ml')}`;
    return json(options.datamuse?.[key] ?? []);
  });
}

describe('distinctWords', () => {
  it('drops the word itself, words containing it and other forms of a kept word', () => {
    expect(distinctWords('enquire', ['ask', 'inquire', 'inquiring', 'enquiry', 'inquired', 'question'])).toEqual([
      'ask',
      'inquire',
      'question',
    ]);
    expect(distinctWords('book', ['account', 'booklet', 'Book', 'record'])).toEqual(['account', 'record']);
  });
});

describe('FreeDictionaryClient', () => {
  it('picks the pronunciation of a word, American when there is no British one', async () => {
    const client = new FreeDictionaryClient(fakeFetch());

    await expect(client.phonetic('up')).resolves.toBe('/ʌp/');
  });

  it('joins the words of a phrase the dictionary does not have', async () => {
    const fetchFn = fakeFetch();
    const client = new FreeDictionaryClient(fetchFn);

    await expect(client.phonetic('fix up')).resolves.toBe('/ˈfɪks ʌp/');
    expect(fetchFn).toHaveBeenCalledWith('https://api.dictionaryapi.dev/api/v2/entries/en/fix%20up', expect.anything());
  });

  it("falls back to Datamuse's IPA for a word, and to nothing", async () => {
    const datamuse = {
      'sp:look': [{ word: 'look', tags: ['v', 'ipa_pron:ɫˈʊk'] }],
      'sp:hang out': [{ word: 'hang out', tags: ['v', 'ipa_pron:hˈæŋˈaʊt'] }],
    };
    const client = new FreeDictionaryClient(fakeFetch({ datamuse }));

    await expect(client.phonetic('hang out')).resolves.toBe('/hˈæŋˈaʊt/');
    // Each word of a phrase may come from Datamuse too.
    await expect(client.phonetic('look up')).resolves.toBe('/lˈʊk ʌp/');
    await expect(client.phonetic('qwzx')).resolves.toBe('');
  });

  it('keeps what the other sources found when one is down', async () => {
    const client = new FreeDictionaryClient(fakeFetch({ down: /dictionaryapi/ }));

    await expect(client.phonetic('fix')).resolves.toBe('');
    await expect(client.sense('fix')).resolves.toBeNull();
  });

  it('takes the part of speech and example of the first meaning with an example', async () => {
    const datamuse = {
      'ml:fix': [
        { word: 'repair', tags: ['syn', 'v'] },
        { word: 'restore', tags: ['v'] },
      ],
    };
    const client = new FreeDictionaryClient(fakeFetch({ datamuse }));

    await expect(client.sense('fix')).resolves.toEqual({
      partOfSpeech: 'verb',
      meaning: '',
      example: 'Can you fix my bike?',
      synonyms: ['mend', 'repair', 'restore'],
    });
  });

  it('calls a phrase Datamuse knows as a verb a phrasal verb', async () => {
    const datamuse = {
      'sp:fix up': [{ word: 'fix up', tags: ['v', 'ipa_pron:fˈɪksˈʌp'] }],
      'ml:fix up': [
        { word: 'arrange', tags: ['syn', 'v'] },
        { word: 'sort out', tags: ['v'] },
        { word: 'fix up', tags: ['v'] },
      ],
    };
    const client = new FreeDictionaryClient(fakeFetch({ datamuse }));

    await expect(client.sense('fix up')).resolves.toEqual({
      partOfSpeech: 'phrasal verb',
      meaning: '',
      example: '',
      synonyms: ['arrange', 'sort out'],
    });
  });

  it('fetches a word once for both the pronunciation and the sense', async () => {
    const fetchFn = fakeFetch();
    const client = new FreeDictionaryClient(fetchFn);

    await Promise.all([client.phonetic('fix'), client.sense('fix')]);

    const dictionaryCalls = fetchFn.mock.calls.filter(([url]) => url.includes('dictionaryapi'));
    expect(dictionaryCalls).toHaveLength(1);
  });
});
