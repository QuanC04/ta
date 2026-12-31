import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MYSQL_MISSING_PARENT, mysqlErrorCode } from '../../database/errors.js';
import { TracksService } from '../tracks/tracks.service.js';
import { alignLines, type LineTiming, type TimedWord } from './align.js';
import type {
  AlignmentStatus,
  AlignRequest,
  AlignResponse,
  TranscribeRequest,
  TranscribeResponse,
} from './alignment.schemas.js';
import { TrackWordsRepository } from './track-words.repository.js';
import { SpeechRecognizer } from './speech-recognizer.js';

interface Heard {
  words: TimedWord[];
  /** 0 when the stored words were reused. */
  elapsedSec: number;
  cached: boolean;
}

const round2 = (sec: number) => Math.round(sec * 100) / 100;

/**
 * What Whisper hears in a track (heard once per track and model, then stored): the start
 * times of a transcript's lines, or the words themselves to build a transcript from.
 */
@Injectable()
export class AlignmentService {
  private readonly logger = new Logger(AlignmentService.name);
  /** Whisper takes the CPU for a minute or more: one track at a time. */
  private running = false;

  constructor(
    private readonly tracks: TracksService,
    private readonly trackWords: TrackWordsRepository,
    private readonly whisper: SpeechRecognizer,
  ) {}

  async status(): Promise<AlignmentStatus> {
    return {
      installed: await this.whisper.installed(),
      model: this.whisper.model,
      secondsPerAudioSecond: this.whisper.secondsPerAudioSecond,
    };
  }

  async align(trackId: number, input: AlignRequest, signal: AbortSignal): Promise<AlignResponse> {
    const heard = await this.heardWords(trackId, input.force, signal);
    let timings: LineTiming[];
    try {
      timings = alignLines(input.lines, heard.words);
    } catch (error) {
      if (error instanceof RangeError) throw new BadRequestException('The transcript is too long to sync at once');
      throw error;
    }
    return {
      lines: timings,
      model: this.whisper.model,
      heardWords: heard.words.length,
      elapsedSec: heard.elapsedSec,
      cached: heard.cached,
    };
  }

  async transcribe(trackId: number, input: TranscribeRequest, signal: AbortSignal): Promise<TranscribeResponse> {
    const heard = await this.heardWords(trackId, input.force, signal);
    return {
      words: heard.words.map((w) => ({ text: w.text, startSec: round2(w.start), endSec: round2(w.end) })),
      model: this.whisper.model,
      elapsedSec: heard.elapsedSec,
      cached: heard.cached,
    };
  }

  /** The words stored for this track and model, or heard by Whisper now (then stored). */
  private async heardWords(trackId: number, force: boolean, signal: AbortSignal): Promise<Heard> {
    await this.tracks.findOne(trackId); // 404 for a missing track
    const stored = force ? undefined : await this.trackWords.find(trackId);
    if (stored && stored.model === this.whisper.model) return { words: stored.words, elapsedSec: 0, cached: true };

    if (!(await this.whisper.installed())) {
      throw new ServiceUnavailableException('Whisper is not installed: run apps/server/scripts/install-whisper.ps1');
    }
    if (this.running) throw new ConflictException('Whisper is already busy with another track');
    this.running = true;
    const started = Date.now();
    let words: TimedWord[];
    try {
      // From R2 the MP3 is downloaded to a temporary file first; a missing file is a 404.
      words = await this.tracks.withAudioFile(trackId, (path) => this.listen(trackId, path, signal), signal);
    } finally {
      this.running = false;
    }
    const elapsedSec = Math.round((Date.now() - started) / 100) / 10;
    this.logger.log(`Whisper heard ${words.length} words in track ${trackId} in ${elapsedSec} s`);

    try {
      await this.trackWords.save(trackId, this.whisper.model, words);
    } catch (error) {
      // The track was deleted while Whisper was running.
      if (mysqlErrorCode(error) === MYSQL_MISSING_PARENT) throw new NotFoundException('Track not found');
      throw error;
    }
    return { words, elapsedSec, cached: false };
  }

  private async listen(trackId: number, audioPath: string, signal: AbortSignal): Promise<TimedWord[]> {
    try {
      return await this.whisper.transcribe(audioPath, signal);
    } catch (error) {
      if (signal.aborted) throw error; // the browser gave up: nobody reads the answer
      if (error instanceof HttpException) throw error; // e.g. Workers AI's limit: its own message
      this.logger.error(`Whisper failed on track ${trackId}`, error instanceof Error ? error.stack : String(error));
      const timedOut = (error as { killed?: boolean } | null)?.killed === true;
      throw new InternalServerErrorException(
        timedOut ? 'Whisper took too long on this track' : 'Whisper could not process this track',
      );
    }
  }
}
