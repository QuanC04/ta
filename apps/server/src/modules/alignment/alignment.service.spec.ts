import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { TracksService } from '../tracks/tracks.service.js';
import { ALIGN_LEAD_SEC, MAX_ALIGN_CELLS, type TimedWord } from './align.js';
import { AlignmentService } from './alignment.service.js';
import type { TrackWordsRepository } from './track-words.repository.js';
import type { SpeechRecognizer } from './speech-recognizer.js';

const heardWords: TimedWord[] = [
  { text: 'Hello?', start: 14, end: 14.5 },
  { text: 'Hi,', start: 15.6, end: 15.8 },
  { text: 'Clive.', start: 16.3, end: 16.6 },
];
const lines = ['Hello?', 'Hi, Clive.'];

function setup(options: { stored?: { model: string; words: TimedWord[] }; installed?: boolean } = {}) {
  const tracks = {
    findOne: vi.fn().mockResolvedValue({ id: 7 }),
    // The MP3 as a file on this machine (a temporary copy when it is in R2).
    withAudioFile: vi.fn((_id: number, use: (path: string) => Promise<unknown>) => use('D:\\uploads\\track.mp3')),
  };
  const trackWords = { find: vi.fn().mockResolvedValue(options.stored), save: vi.fn().mockResolvedValue(undefined) };
  const whisper = {
    model: 'ggml-base.en',
    secondsPerAudioSecond: 0.16,
    installed: vi.fn().mockResolvedValue(options.installed ?? true),
    transcribe: vi.fn().mockResolvedValue(heardWords),
  };
  const service = new AlignmentService(
    tracks as unknown as TracksService,
    trackWords as unknown as TrackWordsRepository,
    whisper as unknown as SpeechRecognizer,
  );
  return { tracks, trackWords, whisper, service, signal: new AbortController().signal };
}

describe('AlignmentService', () => {
  it('lets Whisper hear the track, stores the words and returns the start of each line', async () => {
    const { trackWords, whisper, service, signal } = setup();

    const result = await service.align(7, { lines, force: false }, signal);

    expect(whisper.transcribe).toHaveBeenCalledWith('D:\\uploads\\track.mp3', signal);
    expect(trackWords.save).toHaveBeenCalledWith(7, 'ggml-base.en', heardWords);
    expect(result.lines.map((l) => l.startSec)).toEqual([14 - ALIGN_LEAD_SEC, 15.6 - ALIGN_LEAD_SEC]);
    expect(result).toMatchObject({ model: 'ggml-base.en', heardWords: 3, cached: false });
  });

  it('reuses the stored words without running Whisper', async () => {
    const { whisper, trackWords, service, signal } = setup({ stored: { model: 'ggml-base.en', words: heardWords } });

    const result = await service.align(7, { lines, force: false }, signal);

    expect(whisper.transcribe).not.toHaveBeenCalled();
    expect(trackWords.save).not.toHaveBeenCalled();
    expect(result).toMatchObject({ cached: true, elapsedSec: 0 });
    expect(result.lines[1].startSec).toBe(15.6 - ALIGN_LEAD_SEC);
  });

  it('hears the track again with another model or when asked to', async () => {
    const other = setup({ stored: { model: 'ggml-tiny.en', words: heardWords } });
    await other.service.align(7, { lines, force: false }, other.signal);
    expect(other.whisper.transcribe).toHaveBeenCalled();

    const forced = setup({ stored: { model: 'ggml-base.en', words: heardWords } });
    await forced.service.align(7, { lines, force: true }, forced.signal);
    expect(forced.trackWords.find).not.toHaveBeenCalled();
    expect(forced.whisper.transcribe).toHaveBeenCalled();
  });

  it('answers 404 for a missing track before anything else', async () => {
    const { tracks, whisper, service, signal } = setup();
    tracks.findOne.mockRejectedValue(new NotFoundException('Track not found'));
    await expect(service.align(9, { lines, force: false }, signal)).rejects.toBeInstanceOf(NotFoundException);
    expect(whisper.transcribe).not.toHaveBeenCalled();
  });

  it('answers 503 when Whisper is not installed', async () => {
    const { service, signal } = setup({ installed: false });
    await expect(service.align(7, { lines, force: false }, signal)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('runs one track at a time', async () => {
    const { whisper, service, signal } = setup();
    let finish: (words: TimedWord[]) => void = () => undefined;
    whisper.transcribe.mockReturnValueOnce(new Promise<TimedWord[]>((resolve) => (finish = resolve)));

    const first = service.align(7, { lines, force: false }, signal);
    await vi.waitFor(() => expect(whisper.transcribe).toHaveBeenCalledTimes(1));
    await expect(service.align(8, { lines, force: false }, signal)).rejects.toBeInstanceOf(ConflictException);

    finish(heardWords);
    await expect(first).resolves.toMatchObject({ cached: false });
    await expect(service.align(8, { lines, force: false }, signal)).resolves.toMatchObject({ cached: false });
  });

  it('answers 500 when Whisper fails, and frees the slot', async () => {
    const { whisper, service, signal } = setup();
    whisper.transcribe.mockRejectedValueOnce(new Error('Command failed'));
    await expect(service.align(7, { lines, force: false }, signal)).rejects.toThrow(
      new InternalServerErrorException('Whisper could not process this track'),
    );
    whisper.transcribe.mockRejectedValueOnce(Object.assign(new Error('Command failed'), { killed: true }));
    await expect(service.align(7, { lines, force: false }, signal)).rejects.toThrow('Whisper took too long');
    await expect(service.align(7, { lines, force: false }, signal)).resolves.toBeDefined();
  });

  it('answers 404, not 500, when the MP3 is missing, and frees the slot', async () => {
    const { tracks, whisper, service, signal } = setup();
    tracks.withAudioFile.mockRejectedValueOnce(new NotFoundException('Audio file is missing'));
    await expect(service.align(7, { lines, force: false }, signal)).rejects.toBeInstanceOf(NotFoundException);
    expect(whisper.transcribe).not.toHaveBeenCalled();
    await expect(service.align(7, { lines, force: false }, signal)).resolves.toBeDefined();
  });

  it('passes the abort on unchanged when the browser gave up', async () => {
    const { whisper, trackWords, service } = setup();
    const abort = new AbortController();
    const aborted = new DOMException('This operation was aborted', 'AbortError');
    whisper.transcribe.mockImplementationOnce(async () => {
      abort.abort();
      throw aborted;
    });
    await expect(service.align(7, { lines, force: false }, abort.signal)).rejects.toBe(aborted);
    expect(trackWords.save).not.toHaveBeenCalled();
  });

  it('answers 404 when the track was deleted while Whisper listened', async () => {
    const { trackWords, service, signal } = setup();
    trackWords.save.mockRejectedValue(Object.assign(new Error('fk'), { cause: { code: 'ER_NO_REFERENCED_ROW_2' } }));
    await expect(service.align(7, { lines, force: false }, signal)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('answers 400 for a transcript too long to align', async () => {
    const many = Array.from({ length: Math.ceil(Math.sqrt(MAX_ALIGN_CELLS)) + 1 }, (_, i) => ({ text: `w${i}`, start: i, end: i + 0.5 }));
    const { service, signal } = setup({ stored: { model: 'ggml-base.en', words: many } });
    const longLines = [many.map((w) => w.text).join(' ')];
    await expect(service.align(7, { lines: longLines, force: false }, signal)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns the heard words with their times for building a transcript', async () => {
    const { trackWords, whisper, service, signal } = setup();
    whisper.transcribe.mockResolvedValueOnce([{ text: 'Hello?', start: 14.004, end: 14.4967 }]);

    const result = await service.transcribe(7, { force: false }, signal);

    expect(result).toMatchObject({ model: 'ggml-base.en', cached: false });
    expect(result.words).toEqual([{ text: 'Hello?', startSec: 14, endSec: 14.5 }]);
    expect(trackWords.save).toHaveBeenCalledWith(7, 'ggml-base.en', [{ text: 'Hello?', start: 14.004, end: 14.4967 }]);
  });

  it('builds a transcript from the stored words, or hears the track again when asked to', async () => {
    const cached = setup({ stored: { model: 'ggml-base.en', words: heardWords } });
    await expect(cached.service.transcribe(7, { force: false }, cached.signal)).resolves.toMatchObject({
      cached: true,
      elapsedSec: 0,
      words: [
        { text: 'Hello?', startSec: 14, endSec: 14.5 },
        { text: 'Hi,', startSec: 15.6, endSec: 15.8 },
        { text: 'Clive.', startSec: 16.3, endSec: 16.6 },
      ],
    });
    expect(cached.whisper.transcribe).not.toHaveBeenCalled();

    const forced = setup({ stored: { model: 'ggml-base.en', words: heardWords } });
    await forced.service.transcribe(7, { force: true }, forced.signal);
    expect(forced.whisper.transcribe).toHaveBeenCalled();
  });

  it('shares the one-track-at-a-time slot between syncing and transcribing', async () => {
    const { whisper, service, signal } = setup();
    let finish: (words: TimedWord[]) => void = () => undefined;
    whisper.transcribe.mockReturnValueOnce(new Promise<TimedWord[]>((resolve) => (finish = resolve)));

    const syncing = service.align(7, { lines, force: false }, signal);
    await vi.waitFor(() => expect(whisper.transcribe).toHaveBeenCalledTimes(1));
    await expect(service.transcribe(8, { force: false }, signal)).rejects.toBeInstanceOf(ConflictException);
    finish(heardWords);
    await syncing;
  });

  it('reports whether Whisper is installed and how fast it usually is', async () => {
    await expect(setup({ installed: false }).service.status()).resolves.toEqual({
      installed: false,
      model: 'ggml-base.en',
      secondsPerAudioSecond: 0.16,
    });
  });
});
