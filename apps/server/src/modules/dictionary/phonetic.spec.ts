import { joinPhonetics, pickPhonetic, slashed } from './phonetic.js';

const audio = (word: string, accent: string) => `https://api.dictionaryapi.dev/media/pronunciations/en/${word}-${accent}.mp3`;

describe('pickPhonetic', () => {
  it('prefers the British pronunciation', () => {
    expect(
      pickPhonetic([
        { text: '/ɪŋˈkwaɪɹ/', audio: '' },
        { text: '/ɪŋˈkwaɪə/', audio: audio('enquire', 'uk') },
      ]),
    ).toBe('/ɪŋˈkwaɪə/');
  });

  it('takes the American one when there is no British one, skipping other accents', () => {
    expect(
      pickPhonetic([
        { text: '/ap/', audio: '' },
        { text: '/ap/', audio: audio('up', 'au') },
        { text: '/ʌp/', audio: '' },
        { text: '/ʌp/', audio: audio('up', 'us') },
      ]),
    ).toBe('/ʌp/');
  });

  it('otherwise takes the most frequent one without a named accent', () => {
    expect(
      pickPhonetic([
        { text: '/a/', audio: audio('x', 'au') },
        { text: '/b/', audio: '' },
        { text: '/c/', audio: '' },
        { text: '/c/', audio: '' },
      ]),
    ).toBe('/c/');
    expect(pickPhonetic([{ text: '/ap/', audio: audio('up', 'au') }])).toBe('/ap/');
  });

  it('gives an empty string when there is no text', () => {
    expect(pickPhonetic([])).toBe('');
    expect(pickPhonetic([{ text: ' ', audio: audio('x', 'uk') }])).toBe('');
  });
});

describe('joinPhonetics', () => {
  it('joins the words of a phrase into one pair of slashes', () => {
    expect(joinPhonetics(['/ˈfɪks/', '/ʌp/'])).toBe('/ˈfɪks ʌp/');
  });

  it('gives up when a word has no pronunciation', () => {
    expect(joinPhonetics(['/ˈfɪks/', ''])).toBe('');
    expect(joinPhonetics([])).toBe('');
  });
});

describe('slashed', () => {
  it('normalises slashes and brackets', () => {
    expect(slashed('fˈɪksˈʌp')).toBe('/fˈɪksˈʌp/');
    expect(slashed('[bʊk]')).toBe('/bʊk/');
    expect(slashed(' /bʊk/ ')).toBe('/bʊk/');
    expect(slashed('//')).toBe('');
  });
});
