import {
  ALIGN_LEAD_SEC,
  ALIGN_TAIL_SEC,
  alignLines,
  alignSequences,
  alignWords,
  normalizeWords,
  splitWords,
  type TimedWord,
} from './align.js';

/** Heard words one after another, 0.5 s each, starting at `from`. */
function heard(text: string, from = 0): TimedWord[] {
  return text.split(' ').map((w, i) => ({ text: w, start: from + i * 0.5, end: from + i * 0.5 + 0.4 }));
}

describe('normalizeWords', () => {
  it('keeps letters, digits and apostrophes in lowercase', () => {
    expect(normalizeWords('Hi, Clive. Is that you?')).toEqual(['hi', 'clive', 'is', 'that', 'you']);
    expect(normalizeWords('Don’t   worry -- it’s fine!')).toEqual(["don't", 'worry', "it's", 'fine']);
  });

  it('splits spelled-out words into letters', () => {
    expect(normalizeWords('S-A-N-J-A-Y, right?')).toEqual(['s', 'a', 'n', 'j', 'a', 'y', 'right']);
  });

  it('writes small numbers as words and keeps larger ones', () => {
    expect(normalizeWords('Exercise 7, page 125')).toEqual(['exercise', 'seven', 'page', '125']);
  });

  it('drops quotes around a word', () => {
    expect(normalizeWords("'Hello'")).toEqual(['hello']);
  });
});

describe('alignSequences', () => {
  it('pairs identical sequences word by word', () => {
    expect(alignSequences(['a', 'b', 'c'], ['a', 'b', 'c'])).toEqual([0, 1, 2]);
  });

  it('skips extra heard words at the start and the end for free', () => {
    const script = ['hello', 'clive'];
    const pairs = alignSequences(script, ['track', 'eleven', 'unit', 'two', 'hello', 'clive', 'music']);
    expect(pairs).toEqual([4, 5]);
  });

  it('leaves a word Whisper did not hear unpaired', () => {
    expect(alignSequences(['so', 'we', 'really', 'have', 'not'], ['so', 'we', 'have', 'not'])).toEqual([0, 1, -1, 2, 3]);
  });

  it('pairs a misheard word with what was heard in its place', () => {
    expect(alignSequences(['called', 'sanjay', 'dubashi', 'ok'], ['called', 'sanjay', 'dabashi', 'ok'])).toEqual([
      0, 1, 2, 3,
    ]);
  });

  it('skips heard words in the middle that are not in the transcript', () => {
    expect(alignSequences(['yes', 'i', 'did'], ['yes', 'um', 'er', 'i', 'did'])).toEqual([0, 3, 4]);
  });

  it('returns no pairs when one side is empty', () => {
    expect(alignSequences(['a'], [])).toEqual([-1]);
    expect(alignSequences([], ['a'])).toEqual([]);
  });
});

describe('alignLines', () => {
  it('starts each line at its first word, a little early', () => {
    const lines = ['Hello?', 'Hi, Clive, is that you?', 'Yes, hi, Debbie.'];
    const words = heard('Hello? Hi, Clive, is that you? Yes, hi, Debbie.', 10);
    const timings = alignLines(lines, words);
    expect(timings.map((t) => t.startSec)).toEqual([10 - ALIGN_LEAD_SEC, 10.5 - ALIGN_LEAD_SEC, 13 - ALIGN_LEAD_SEC]);
    expect(timings.map((t) => t.confidence)).toEqual([1, 1, 1]);
  });

  it('gives only the last line an end, after its last word', () => {
    const timings = alignLines(['One two.', 'Three four.'], heard('one two three four'));
    expect(timings[0].endSec).toBeNull();
    expect(timings[1].endSec).toBeCloseTo(1.5 + 0.4 + ALIGN_TAIL_SEC, 2);
  });

  it('ignores an announced track number before the dialogue', () => {
    const words = heard('Track 11. Unit 2. Hello? Hi, Clive.');
    const timings = alignLines(['Hello?', 'Hi, Clive.'], words);
    expect(timings[0].startSec).toBe(2 - ALIGN_LEAD_SEC);
    expect(timings[1].startSec).toBe(2.5 - ALIGN_LEAD_SEC);
  });

  it('starts a line split in the middle of a sentence at its own first word', () => {
    const lines = ['You know, he just turned up out of the blue,', 'so we have no details for him.'];
    const words = heard('You know, he just turned up out of the blue, so we have no details for him.', 28);
    expect(alignLines(lines, words)[1].startSec).toBe(28 + 10 * 0.5 - ALIGN_LEAD_SEC);
  });

  it('has low confidence for a line Whisper heard differently', () => {
    const lines = ['First, he is called Sanjay Dubashi.', 'Correct.'];
    const words = heard('First, he is called Sanjay Dabashi. Correct.');
    const [first] = alignLines(lines, words);
    expect(first.confidence).toBeCloseTo(5 / 6, 2);
    const [noisy] = alignLines(['Blah blah blah blah.', 'Correct.'], heard('Mumble mumble. Correct.'));
    expect(noisy.confidence).toBe(0);
  });

  it('leaves a line Whisper did not hear at all without a start', () => {
    const timings = alignLines(['Hello there.', 'Mmm.', 'Goodbye now.'], heard('Hello there. Goodbye now.'));
    expect(timings[1].startSec).toBeNull();
    expect(timings[1].confidence).toBe(0);
    expect(timings[2].startSec).toBe(1 - ALIGN_LEAD_SEC);
  });

  it('never lets a start go before the start of the track', () => {
    expect(alignLines(['Hello.'], heard('Hello.', 0.05))[0].startSec).toBe(0);
  });

  it('keeps starts increasing', () => {
    // Two words heard at the same time: the second line cannot start before the first one.
    const words: TimedWord[] = [
      { text: 'yes', start: 5, end: 5.3 },
      { text: 'no', start: 5, end: 5.3 },
    ];
    const timings = alignLines(['Yes.', 'No.'], words);
    expect(timings[0].startSec).toBe(5 - ALIGN_LEAD_SEC);
    expect(timings[1].startSec).toBeNull();
  });

  it('handles lines without words and empty input', () => {
    expect(alignLines(['...', 'Hello.'], heard('Hello.', 1))).toEqual([
      { startSec: null, endSec: null, confidence: 0 },
      { startSec: 1 - ALIGN_LEAD_SEC, endSec: 1.4 + ALIGN_TAIL_SEC, confidence: 1 },
    ]);
    expect(alignLines(['Hello.'], [])).toEqual([{ startSec: null, endSec: null, confidence: 0 }]);
    expect(alignLines([], heard('hello'))).toEqual([]);
  });
});

describe('splitWords', () => {
  it('splits a line at spaces and keeps the punctuation on its word', () => {
    expect(splitWords('  Hi,   Clive. Is that you? ')).toEqual(['Hi,', 'Clive.', 'Is', 'that', 'you?']);
    expect(splitWords('')).toEqual([]);
  });
});

describe('alignWords', () => {
  const lead = (sec: number) => Math.round((sec - ALIGN_LEAD_SEC) * 100) / 100;

  it('times each word of each line, a little early like the lines', () => {
    const timings = alignWords(['Hello?', 'Hi, Clive.'], heard('Hello? Hi, Clive.', 10));

    expect(timings).toEqual([
      [{ start: lead(10), end: lead(10.4) }],
      [
        { start: lead(10.5), end: lead(10.9) },
        { start: lead(11), end: lead(11.4) },
      ],
    ]);
  });

  it('leaves a word Whisper did not hear, and a word of only punctuation, without a time', () => {
    const timings = alignWords(['Yes — I did.'], heard('Yes did', 5));

    expect(timings[0][0]).toEqual({ start: lead(5), end: lead(5.4) });
    expect(timings[0][1]).toBeNull(); // —
    expect(timings[0][2]).toBeNull(); // I
    expect(timings[0][3]).toEqual({ start: lead(5.5), end: lead(5.9) });
  });

  it('runs a spelled-out word from its first letter to its last', () => {
    const timings = alignWords(['It is S-A-M, right?'], heard('It is S A M right', 0));

    expect(timings[0][2]).toEqual({ start: lead(1), end: lead(2.4) });
    expect(timings[0][3]).toEqual({ start: lead(2.5), end: lead(2.9) });
  });

  it('never times a word before the start of the track', () => {
    expect(alignWords(['Go'], heard('Go', 0.1))[0][0]).toEqual({ start: 0, end: lead(0.5) });
  });

  it('drops a time that goes back before the word ahead of it', () => {
    const words: TimedWord[] = [
      { text: 'one', start: 3, end: 3.4 },
      { text: 'two', start: 1, end: 1.4 }, // a wrong time from the recognizer
      { text: 'three', start: 4, end: 4.4 },
    ];

    expect(alignWords(['one two three'], words)[0].map((w) => w?.start ?? null)).toEqual([lead(3), null, lead(4)]);
  });

  it('gives every word of every line an entry, also with nothing heard', () => {
    expect(alignWords(['Hi there', '', 'Bye'], [])).toEqual([[null, null], [], [null]]);
  });
});
