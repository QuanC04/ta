import { Inject, Injectable } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import type { TimedWord } from './align.js';
import { SpeechRecognizer } from './speech-recognizer.js';
import { dtwPreset, wordsFromWhisperJson } from './whisper-json.js';

export const WHISPER_OPTIONS = Symbol('WHISPER_OPTIONS');
export const EXEC_FILE = Symbol('EXEC_FILE');

export interface WhisperOptions {
  /** Absolute path of whisper-cli.exe. */
  cli: string;
  /** Absolute path of the ggml model, e.g. ggml-base.en.bin. */
  model: string;
  threads: number;
}

/** node:child_process execFile, promisified: injectable so tests never start a process. */
export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { signal: AbortSignal; timeout: number; windowsHide: boolean; maxBuffer: number },
) => Promise<unknown>;

export const execFileProvider = { provide: EXEC_FILE, useValue: promisify(execFile) as ExecFileFn };

/** A 30-minute track takes a few minutes on a laptop CPU; past this something is wrong. */
export const WHISPER_TIMEOUT_MS = 20 * 60_000;

/** base.en with 4 threads on a laptop CPU: a 4:30 track took 39 s, a 4:18 track 35-42 s. */
export const WHISPER_SECONDS_PER_AUDIO_SECOND = 0.16;

/** Runs whisper.cpp on this machine and returns the words it heard, with their times. */
@Injectable()
export class WhisperRunner extends SpeechRecognizer {
  readonly secondsPerAudioSecond = WHISPER_SECONDS_PER_AUDIO_SECOND;

  constructor(
    @Inject(WHISPER_OPTIONS) private readonly options: WhisperOptions,
    @Inject(EXEC_FILE) private readonly exec: ExecFileFn,
  ) {
    super();
  }

  /** Stored with the words, so changing the model hears the track again: "ggml-base.en". */
  get model(): string {
    return basename(this.options.model).replace(/\.bin$/i, '');
  }

  async installed(): Promise<boolean> {
    try {
      await Promise.all([access(this.options.cli), access(this.options.model)]);
      return true;
    } catch {
      return false;
    }
  }

  /** Throws when whisper-cli fails, times out or `signal` aborts it (the process is killed). */
  async transcribe(audioPath: string, signal: AbortSignal): Promise<TimedWord[]> {
    const dir = await mkdtemp(join(tmpdir(), 'ta-whisper-'));
    try {
      const output = join(dir, 'result');
      const preset = dtwPreset(this.options.model);
      await this.exec(
        this.options.cli,
        [
          '--model', this.options.model,
          '--file', audioPath,
          '--language', 'en',
          '--threads', String(this.options.threads),
          '--output-json-full',
          '--output-file', output,
          '--no-prints',
          // Each 30 s window is heard on its own: with the text before it as context, Whisper drifted into
          // writing without full stops on a 4-minute track (12 of 64 segments ended a sentence, 27 of 41 without).
          '--max-context', '0',
          // DTW word times are closer to the speech; whisper.cpp computes them only without flash attention.
          ...(preset ? ['--no-flash-attn', '--dtw', preset] : []),
        ],
        { signal, timeout: WHISPER_TIMEOUT_MS, windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
      );
      return wordsFromWhisperJson(JSON.parse(await readFile(`${output}.json`, 'utf8')));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
