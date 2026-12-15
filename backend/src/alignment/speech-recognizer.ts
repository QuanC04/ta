import type { TimedWord } from './align.js';

/**
 * Hears the words of an audio file, with their times: whisper.cpp on this machine
 * (WhisperRunner) or Cloudflare Workers AI (WorkersAiRecognizer), chosen in AlignmentModule.
 */
export abstract class SpeechRecognizer {
  /** Stored with the words, so another model or service hears the track again. */
  abstract readonly model: string;

  /** Usual seconds of work per second of audio, so the page can say how long to wait. */
  abstract readonly secondsPerAudioSecond: number;

  /** False when it cannot run: whisper.cpp not installed. */
  abstract installed(): Promise<boolean>;

  /** Throws when it fails or `signal` aborts it. */
  abstract transcribe(audioPath: string, signal: AbortSignal): Promise<TimedWord[]>;
}
