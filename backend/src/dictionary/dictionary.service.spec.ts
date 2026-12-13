import { NotFoundException } from '@nestjs/common';
import { DictionaryService } from './dictionary.service.js';
import type { FreeDictionaryClient } from './free-dictionary.client.js';
import type { GeminiClient } from './gemini.client.js';
import type { WordSense } from './word-info.js';

const fromGemini: WordSense = {
  partOfSpeech: 'phrasal verb',
  meaning: 'thu xếp',
  example: 'She fixed up a meeting.',
  synonyms: ['arrange'],
};
const fromDictionary: WordSense = { partOfSpeech: 'verb', meaning: '', example: '', synonyms: ['sort out'] };

function setup(options: { geminiEnabled?: boolean } = {}) {
  const free = { phonetic: vi.fn().mockResolvedValue('/ˈfɪks ʌp/'), sense: vi.fn().mockResolvedValue(fromDictionary) };
  const gemini = { enabled: options.geminiEnabled ?? true, lookup: vi.fn().mockResolvedValue(fromGemini) };
  const service = new DictionaryService(free as unknown as FreeDictionaryClient, gemini as unknown as GeminiClient);
  return { free, gemini, service };
}

describe('DictionaryService', () => {
  it('takes the pronunciation from the dictionary and the rest from Gemini', async () => {
    const { free, gemini, service } = setup();

    await expect(service.lookup('  fix   up ', 'Fix up a time.')).resolves.toEqual({
      word: 'fix up',
      phonetic: '/ˈfɪks ʌp/',
      ...fromGemini,
      source: 'gemini',
    });
    expect(gemini.lookup).toHaveBeenCalledWith('fix up', 'Fix up a time.');
    expect(free.phonetic).toHaveBeenCalledWith('fix up');
    expect(free.sense).not.toHaveBeenCalled();
  });

  it('keeps the pronunciation empty rather than asking Gemini for one', async () => {
    const { free, service } = setup();
    free.phonetic.mockResolvedValue('');

    await expect(service.lookup('fix up')).resolves.toMatchObject({ phonetic: '', meaning: 'thu xếp' });
  });

  it('uses the free dictionary when Gemini fails, and asks Gemini again next time', async () => {
    const { gemini, service } = setup();
    gemini.lookup.mockRejectedValueOnce(new Error('Gemini responded 429'));

    await expect(service.lookup('fix up')).resolves.toMatchObject({ ...fromDictionary, source: 'dictionary' });
    await expect(service.lookup('fix up')).resolves.toMatchObject({ source: 'gemini' });
    expect(gemini.lookup).toHaveBeenCalledTimes(2);
  });

  it('uses only the free dictionary without a key, and remembers the answer', async () => {
    const { free, gemini, service } = setup({ geminiEnabled: false });

    await service.lookup('fix up');
    await expect(service.lookup('Fix Up')).resolves.toMatchObject({ source: 'dictionary', synonyms: ['sort out'] });
    expect(gemini.lookup).not.toHaveBeenCalled();
    expect(free.sense).toHaveBeenCalledTimes(1);
  });

  it('answers 404 when no source knows the word', async () => {
    const { free, service } = setup({ geminiEnabled: false });
    free.phonetic.mockResolvedValue('');
    free.sense.mockResolvedValue(null);

    await expect(service.lookup('qwzx')).rejects.toBeInstanceOf(NotFoundException);
  });
});
