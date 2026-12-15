import { BadRequestException, Injectable } from '@nestjs/common';
import { TranscriptsService } from '../transcripts/transcripts.service.js';
import { alignWords, type WordTiming } from './align.js';
import type { WordTimesResponse } from './alignment.schemas.js';
import { TrackWordsRepository } from './track-words.repository.js';

/**
 * When each word of a track's saved transcript is said, so the listening page can light up
 * the word being heard. Uses only the words stored when Whisper heard the track: never runs it.
 */
@Injectable()
export class WordTimesService {
  constructor(
    private readonly transcripts: TranscriptsService,
    private readonly trackWords: TrackWordsRepository,
  ) {}

  async wordTimes(trackId: number): Promise<WordTimesResponse> {
    const transcript = await this.transcripts.get(trackId); // 404 without a transcript
    const stored = await this.trackWords.find(trackId);
    if (!stored) return { model: null, lines: [] };

    let timings: (WordTiming | null)[][];
    try {
      timings = alignWords(
        transcript.lines.map((l) => l.text),
        stored.words,
      );
    } catch (error) {
      if (error instanceof RangeError) throw new BadRequestException('The transcript is too long to time word by word');
      throw error;
    }
    return {
      model: stored.model,
      lines: timings.map((line) => line.map((w) => (w ? [w.start, w.end] : null))),
    };
  }
}
