import { Body, Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import {
  type AlignRequest,
  alignSchema,
  trackIdSchema,
  type TranscribeRequest,
  transcribeSchema,
} from './alignment.schemas.js';
import { AlignmentService } from './alignment.service.js';
import { WordTimesService } from './word-times.service.js';

/** Aborts when the browser goes away before the answer (Hủy, page closed): whisper-cli stops too. */
function abortOnClose(res: ServerResponse): AbortSignal {
  const abort = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) abort.abort();
  });
  return abort.signal;
}

@Controller()
export class AlignmentController {
  constructor(
    private readonly alignment: AlignmentService,
    private readonly words: WordTimesService,
  ) {}

  /** Whether Whisper is installed, so the page can explain how before anyone waits. */
  @Get('alignment')
  status() {
    return this.alignment.status();
  }

  /** When each word of the saved transcript is said, from the words stored for the track (no Whisper). */
  @Get('tracks/:trackId/word-times')
  wordTimes(@Param('trackId', { schema: trackIdSchema }) trackId: number) {
    return this.words.wordTimes(trackId);
  }

  /** Start times for the given lines of a track's transcript (takes a minute when Whisper must listen). */
  @Post('tracks/:trackId/align')
  @HttpCode(200)
  align(
    @Param('trackId', { schema: trackIdSchema }) trackId: number,
    @Body({ schema: alignSchema }) body: AlignRequest,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    return this.alignment.align(trackId, body, abortOnClose(res));
  }

  /** The words Whisper hears in a track, with their times, for a track without a transcript. */
  @Post('tracks/:trackId/transcribe')
  @HttpCode(200)
  transcribe(
    @Param('trackId', { schema: trackIdSchema }) trackId: number,
    @Body({ schema: transcribeSchema }) body: TranscribeRequest,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    return this.alignment.transcribe(trackId, body, abortOnClose(res));
  }
}
