import { decodeWords, encodeWords } from './track-words.repository.js';

describe('encodeWords / decodeWords', () => {
  it('stores words as [text, startMs, endMs] and reads them back', () => {
    const words = [
      { text: 'Hello.', start: 13.88, end: 15.31 },
      { text: 'Hi,', start: 16.02, end: 16.02 },
    ];
    const json = encodeWords(words);
    expect(json).toBe('[["Hello.",13880,15310],["Hi,",16020,16020]]');
    expect(decodeWords(json)).toEqual(words);
  });

  it('reads something else as nothing stored', () => {
    expect(decodeWords('not json')).toBeNull();
    expect(decodeWords('[{"text":"a"}]')).toBeNull();
    expect(decodeWords('[]')).toEqual([]);
  });
});
