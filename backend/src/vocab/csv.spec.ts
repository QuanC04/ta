import { cardsFromCsv, cardsToCsv, parseCsv } from './csv.js';

const card = (word: string, meaning = '') => ({
  word,
  meaning,
  phonetic: '',
  example: '',
  note: '',
  partOfSpeech: '',
  synonyms: '',
});

describe('csv', () => {
  it('parses quotes, escaped quotes, commas and new lines inside cells', () => {
    expect(parseCsv('a,"b, c","say ""hi""\nthere"\r\n\r\nd,e,f')).toEqual([
      ['a', 'b, c', 'say "hi"\nthere'],
      ['d', 'e', 'f'],
    ]);
  });

  it('detects tab and semicolon separators and drops a BOM', () => {
    expect(parseCsv('﻿apple\tquả táo')).toEqual([['apple', 'quả táo']]);
    expect(parseCsv('apple;quả táo')).toEqual([['apple', 'quả táo']]);
  });

  it('reads two columns without a header as word and meaning', () => {
    expect(cardsFromCsv('apple,quả táo\nbook,quyển sách')).toEqual({
      cards: [card('apple', 'quả táo'), card('book', 'quyển sách')],
      invalid: 0,
    });
  });

  it('maps columns by a header row, in English or Vietnamese', () => {
    const { cards } = cardsFromCsv('Ghi chú,Nghĩa,Từ,Phiên âm\nB1,đặt trước,book, /bʊk/ ');

    expect(cards).toEqual([{ ...card('book', 'đặt trước'), phonetic: '/bʊk/', note: 'B1' }]);
  });

  it('reads part of speech and synonyms by their Vietnamese headers', () => {
    const { cards } = cardsFromCsv('Từ,Từ loại,Đồng nghĩa\nfix up,phrasal verb,"arrange, sort out"');

    expect(cards).toEqual([{ ...card('fix up'), partOfSpeech: 'phrasal verb', synonyms: 'arrange, sort out' }]);
  });

  it('counts rows without a word or with a too long field as invalid', () => {
    expect(cardsFromCsv(`,no word\nok,fine\n${'x'.repeat(201)},too long`)).toEqual({
      cards: [card('ok', 'fine')],
      invalid: 2,
    });
  });

  it('writes a header and quotes what needs quoting, readable back', () => {
    const cards = [
      {
        ...card('fully equipped', 'đầy đủ, "xịn"'),
        example: 'line 1\nline 2',
        partOfSpeech: 'adjective',
        synonyms: 'furnished, fitted out',
      },
    ];
    const csv = cardsToCsv(cards);

    expect(csv.startsWith('﻿word,meaning,phonetic,example,note,partOfSpeech,synonyms\r\n')).toBe(true);
    expect(csv).toContain('"đầy đủ, ""xịn"""');
    expect(cardsFromCsv(csv)).toEqual({ cards, invalid: 0 });
  });
});
