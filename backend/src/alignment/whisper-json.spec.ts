import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dtwPreset, wordsFromWhisperJson } from './whisper-json.js';

/** Trimmed from a real `whisper-cli -ojf -nfa -dtw base.en` run (offsets in ms, t_dtw in 1/100 s). */
const sample = {
  systeminfo: '…',
  transcription: [
    {
      offsets: { from: 0, to: 7360 },
      text: ' Track 11. Listening.',
      tokens: [
        { text: '[_BEG_]', offsets: { from: 0, to: 0 }, id: 50363, p: 0.79, t_dtw: -1 },
        { text: ' Track', offsets: { from: 420, to: 810 }, id: 17762, p: 0.58, t_dtw: 50 },
        { text: ' 11', offsets: { from: 810, to: 1230 }, id: 1367, p: 0.93, t_dtw: 92 },
        { text: '.', offsets: { from: 2140, to: 2140 }, id: 13, p: 0.39, t_dtw: 204 },
        { text: ' List', offsets: { from: 3490, to: 3750 }, id: 7343, p: 0.66, t_dtw: 358 },
        { text: 'ening', offsets: { from: 3750, to: 4020 }, id: 3101, p: 1, t_dtw: 386 },
        { text: '.', offsets: { from: 4520, to: 4690 }, id: 13, p: 0.84, t_dtw: 456 },
        { text: '[_TT_368]', offsets: { from: 7360, to: 7360 }, id: 50731, p: 0.01, t_dtw: -1 },
      ],
    },
    {
      offsets: { from: 14080, to: 19760 },
      text: ' Hello. Hi, Clive - is that you?',
      tokens: [
        { text: ' Hello', offsets: { from: 14080, to: 14080 }, id: 18435, p: 0.88, t_dtw: 1388 },
        { text: '.', offsets: { from: 14450, to: 15310 }, id: 13, p: 0.48, t_dtw: 1560 },
        { text: ' Hi', offsets: { from: 15630, to: 15630 }, id: 15902, p: 0.61, t_dtw: 1602 },
        { text: ',', offsets: { from: 15630, to: 15790 }, id: 11, p: 0.44, t_dtw: 1626 },
        { text: ' Clive', offsets: { from: 16290, to: 16300 }, id: 47722, p: 0.97, t_dtw: 1640 },
        { text: ' -', offsets: { from: 16300, to: 16570 }, id: 532, p: 0.62, t_dtw: 1698 },
        { text: ' is', offsets: { from: 16710, to: 16770 }, id: 318, p: 0.98, t_dtw: -1 },
        { text: ' that', offsets: { from: 16770, to: 17110 }, id: 326, p: 1, t_dtw: 1718 },
        { text: ' you', offsets: { from: 17110, to: 17170 }, id: 345, p: 1, t_dtw: 1740 },
        { text: '?', offsets: { from: 17570, to: 17760 }, id: 30, p: 0.99, t_dtw: 1788 },
      ],
    },
  ],
};

describe('wordsFromWhisperJson', () => {
  it('joins tokens into words, timed by DTW and ending with their last token (never before the start)', () => {
    expect(wordsFromWhisperJson(sample)).toEqual([
      { text: 'Track', start: 0.5, end: 0.81 },
      { text: '11.', start: 0.92, end: 2.14 },
      { text: 'Listening.', start: 3.58, end: 4.69 },
      { text: 'Hello.', start: 13.88, end: 15.31 },
      { text: 'Hi,', start: 16.02, end: 16.02 },
      { text: 'Clive', start: 16.4, end: 16.57 },
      { text: 'is', start: 16.71, end: 16.77 },
      { text: 'that', start: 17.18, end: 17.18 },
      { text: 'you?', start: 17.4, end: 17.76 },
    ]);
  });

  it('keeps a currency sign or an opening quote with the word after it', () => {
    // Real tokens of "It's £950 a month.": the sign is a token of its own, with a space.
    const body = {
      transcription: [
        {
          tokens: [
            { text: ' It', offsets: { from: 97700, to: 97800 }, t_dtw: 9778 },
            { text: "'s", offsets: { from: 97800, to: 97900 }, t_dtw: 9794 },
            { text: ' £', offsets: { from: 97900, to: 98100 }, t_dtw: 9808 },
            { text: '950', offsets: { from: 98100, to: 98800 }, t_dtw: 9850 },
            { text: ' a', offsets: { from: 98800, to: 99000 }, t_dtw: 9940 },
            { text: ' "', offsets: { from: 99000, to: 99000 }, t_dtw: -1 },
            { text: ' month', offsets: { from: 99000, to: 99300 }, t_dtw: 9910 },
            { text: '."', offsets: { from: 99300, to: 99500 }, t_dtw: 9950 },
          ],
        },
      ],
    };
    expect(wordsFromWhisperJson(body)).toEqual([
      { text: "It's", start: 97.78, end: 97.9 },
      { text: '£950', start: 98.08, end: 98.8 },
      { text: 'a', start: 99.4, end: 99.4 },
      { text: '"month."', start: 99, end: 99.5 },
    ]);
  });

  it('ends a sentence Whisper left open where a pause comes before a capital', () => {
    const tok = (text: string, ms: number) => ({ text, offsets: { from: ms, to: ms + 200 }, t_dtw: ms / 10 });
    const body = {
      transcription: [
        { text: ' on your website', offsets: { from: 0, to: 2000 }, tokens: [tok(' on', 0), tok(' your', 600), tok(' website', 1200)] },
        // 0.64 s of silence, then a capital: a new sentence.
        { text: ' And so we', offsets: { from: 2640, to: 4000 }, tokens: [tok(' And', 2640), tok(' so', 3000), tok(' we', 3400)] },
        // No gap, lower case: the same sentence goes on.
        { text: ' relying on it', offsets: { from: 4000, to: 5000 }, tokens: [tok(' relying', 4000), tok(' on', 4400), tok(' it', 4700)] },
      ],
    };
    expect(wordsFromWhisperJson(body).map((w) => w.text)).toEqual(['on', 'your', 'website.', 'And', 'so', 'we', 'relying', 'on', 'it']);
  });

  it('rejects output of another shape', () => {
    expect(() => wordsFromWhisperJson({ text: 'hello' })).toThrow('unexpected shape');
    expect(wordsFromWhisperJson({ transcription: [] })).toEqual([]);
  });
});

describe('dtwPreset', () => {
  it('reads the preset from the model file name', () => {
    expect(dtwPreset('whisper/ggml-base.en.bin')).toBe('base.en');
    // An absolute path on the machine running the tests (Windows here, Linux on CI).
    expect(dtwPreset(join(tmpdir(), 'whisper', 'ggml-tiny.en.bin'))).toBe('tiny.en');
    expect(dtwPreset('whisper/ggml-base.en-q5_1.bin')).toBe('base.en');
    expect(dtwPreset('whisper/ggml-large-v3-turbo.bin')).toBe('large.v3.turbo');
    expect(dtwPreset('whisper/ggml-small.bin')).toBe('small');
  });

  it('is null for a model it does not know', () => {
    expect(dtwPreset('whisper/my-finetune.bin')).toBeNull();
  });
});
