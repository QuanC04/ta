import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type ExecFileFn, WHISPER_SECONDS_PER_AUDIO_SECOND, WHISPER_TIMEOUT_MS, WhisperRunner } from './whisper.runner.js';
import { WORKERS_AI_SECONDS_PER_AUDIO_SECOND } from './workers-ai.recognizer.js';

const json = {
  transcription: [
    {
      tokens: [
        { text: ' Hello', offsets: { from: 1000, to: 1400 }, t_dtw: 110 },
        { text: '.', offsets: { from: 1400, to: 1500 }, t_dtw: 140 },
      ],
    },
  ],
};

/** A fake whisper-cli that writes its JSON where --output-file says. */
function fakeExec(body: unknown = json) {
  return vi.fn<ExecFileFn>(async (_file, args) => {
    const output = args[args.indexOf('--output-file') + 1];
    await writeFile(`${output}.json`, JSON.stringify(body));
  });
}

describe('WhisperRunner', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'whisper-runner-spec-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const options = (model = 'ggml-base.en.bin') => ({ cli: join(dir, 'whisper-cli.exe'), model: join(dir, model), threads: 3 });

  it('runs whisper-cli with DTW timing and returns the words it heard', async () => {
    const exec = fakeExec();
    const runner = new WhisperRunner(options(), exec);
    const signal = new AbortController().signal;

    await expect(runner.transcribe('C:\\audio\\track.mp3', signal)).resolves.toEqual([
      { text: 'Hello.', start: 1.1, end: 1.5 },
    ]);

    const [file, args, execOptions] = exec.mock.calls[0];
    expect(file).toBe(join(dir, 'whisper-cli.exe'));
    expect(args).toEqual(
      expect.arrayContaining(['--file', 'C:\\audio\\track.mp3', '--language', 'en', '--threads', '3', '--output-json-full']),
    );
    expect(args.slice(-3)).toEqual(['--no-flash-attn', '--dtw', 'base.en']);
    expect(args.join(' ')).toContain('--max-context 0');
    expect(execOptions).toMatchObject({ signal, timeout: WHISPER_TIMEOUT_MS, windowsHide: true });
  });

  it('leaves DTW out for a model without a preset', async () => {
    const exec = fakeExec();
    await new WhisperRunner(options('custom.bin'), exec).transcribe('a.mp3', new AbortController().signal);
    expect(exec.mock.calls[0][1]).not.toContain('--dtw');
  });

  it('passes on a failure of whisper-cli and removes its temporary folder', async () => {
    let output = '';
    const exec = vi.fn<ExecFileFn>(async (_file, args) => {
      output = args[args.indexOf('--output-file') + 1];
      throw new Error('Command failed: whisper-cli.exe');
    });
    await expect(new WhisperRunner(options(), exec).transcribe('a.mp3', new AbortController().signal)).rejects.toThrow(
      'Command failed',
    );
    await expect(access(join(output, '..'))).rejects.toThrow();
  });

  it('is installed only when both the program and the model exist', async () => {
    const runner = new WhisperRunner(options(), fakeExec());
    expect(await runner.installed()).toBe(false);
    await writeFile(join(dir, 'whisper-cli.exe'), '');
    expect(await runner.installed()).toBe(false);
    await writeFile(join(dir, 'ggml-base.en.bin'), '');
    expect(await runner.installed()).toBe(true);
  });

  it('names the model after its file', () => {
    expect(new WhisperRunner(options('ggml-base.en.bin'), fakeExec()).model).toBe('ggml-base.en');
  });

  it('is slower per second of audio than Workers AI', () => {
    expect(new WhisperRunner(options('ggml-base.en.bin'), fakeExec()).secondsPerAudioSecond).toBe(
      WHISPER_SECONDS_PER_AUDIO_SECOND,
    );
    expect(WHISPER_SECONDS_PER_AUDIO_SECOND).toBeGreaterThan(WORKERS_AI_SECONDS_PER_AUDIO_SECOND);
  });
});
