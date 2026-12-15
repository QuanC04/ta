import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { TranscriptsService } from '../transcripts/transcripts.service.js';
import { ALIGN_LEAD_SEC, MAX_ALIGN_CELLS, type TimedWord } from './align.js';
import type { TrackWordsRepository } from './track-words.repository.js';
import { WordTimesService } from './word-times.service.js';

const heardWords: TimedWord[] = [
  { text: 'Hello?', start: 14, end: 14.5 },
  { text: 'Hi,', start: 15.6, end: 15.8 },
  { text: 'Clive.', start: 16.3, end: 16.6 },
];

const line = (text: string) => ({ position: 0, speaker: null, text, startSec: null, endSec: null });

function setup(options: { texts?: string[]; stored?: { model: string; words: TimedWord[] } } = {}) {
  const transcripts = {
    get: vi.fn().mockResolvedValue({
      trackId: 7,
      label: null,
      updatedAt: '2026-12-16T00:00:00.000Z',
      lines: (options.texts ?? ['Hello?', 'Hi, Clive.']).map(line),
    }),
  };
  const trackWords = { find: vi.fn().mockResolvedValue(options.stored) };
  const service = new WordTimesService(
    transcripts as unknown as TranscriptsService,
    trackWords as unknown as TrackWordsRepository,
  );
  return { transcripts, trackWords, service };
}

const early = (sec: number) => Math.round((sec - ALIGN_LEAD_SEC) * 100) / 100;

describe('WordTimesService', () => {
  it('times each word of the saved lines from the stored words', async () => {
    const { trackWords, service } = setup({ stored: { model: 'ggml-base.en', words: heardWords } });

    const result = await service.wordTimes(7);

    expect(trackWords.find).toHaveBeenCalledWith(7);
    expect(result).toEqual({
      model: 'ggml-base.en',
      lines: [
        [[early(14), early(14.5)]],
        [
          [early(15.6), early(15.8)],
          [early(16.3), early(16.6)],
        ],
      ],
    });
  });

  it('has no times for a track Whisper never heard', async () => {
    const { service } = setup();

    expect(await service.wordTimes(7)).toEqual({ model: null, lines: [] });
  });

  it('answers 404 without a transcript', async () => {
    const { transcripts, trackWords, service } = setup();
    transcripts.get.mockRejectedValueOnce(new NotFoundException('No transcript yet'));

    await expect(service.wordTimes(7)).rejects.toBeInstanceOf(NotFoundException);
    expect(trackWords.find).not.toHaveBeenCalled();
  });

  it('answers 400 for a transcript too long to align', async () => {
    const words = Array.from({ length: 1000 }, (_, i): TimedWord => ({ text: 'word', start: i, end: i + 0.5 }));
    const tooMany = Math.ceil(MAX_ALIGN_CELLS / words.length);
    const { service } = setup({ texts: [Array.from({ length: tooMany }, () => 'word').join(' ')], stored: { model: 'm', words } });

    await expect(service.wordTimes(7)).rejects.toBeInstanceOf(BadRequestException);
  });
});
