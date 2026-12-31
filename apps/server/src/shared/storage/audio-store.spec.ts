import { NotFoundException } from '@nestjs/common';
import { InMemoryDisk, LocalDisk, S3Disk } from '@nestjs/storage';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAudioDisk, createLocalCopyDisk } from './audio-disk.js';
import { AudioStore } from './audio-store.js';

const BYTES = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(100, 7)]);

const r2Settings = {
  UPLOAD_DIR: 'uploads',
  R2_ACCOUNT_ID: 'acc123',
  R2_ACCESS_KEY_ID: 'key-id',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'ta-audio',
};
const noR2 = { ...r2Settings, R2_ACCOUNT_ID: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', R2_BUCKET: '' };

describe('AudioStore', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'audio-store-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function localFile(): Promise<string> {
    const path = join(dir, 'upload.mp3');
    await writeFile(path, BYTES);
    return path;
  }

  describe('on a disk the API serves itself', () => {
    let disk: InMemoryDisk;
    let store: AudioStore;

    beforeEach(() => {
      disk = new InMemoryDisk();
      store = new AudioStore(disk);
    });

    it('stores a file as MP3 audio and hashes what it stored', async () => {
      await store.save('a.mp3', await localFile(), BYTES.length);

      expect(await disk.getBuffer('a.mp3')).toEqual(BYTES);
      expect((await disk.stat('a.mp3')).contentType).toBe('audio/mpeg');
      expect(await store.sha256('a.mp3')).toBe(createHash('sha256').update(BYTES).digest('hex'));
      expect(store.remote).toBe(false);
      await expect(store.link('a.mp3')).resolves.toBeUndefined();
    });

    it('lends a temporary copy to a tool, then removes it', async () => {
      await store.save('a.mp3', await localFile(), BYTES.length);
      let lent = '';

      const result = await store.withLocalFile('a.mp3', async (path) => {
        lent = path;
        return readFile(path);
      });

      expect(result).toEqual(BYTES);
      expect(existsSync(lent)).toBe(false);
    });

    it('answers 404 for a missing file, and deleting one is not an error', async () => {
      await expect(store.sha256('none.mp3')).rejects.toBeInstanceOf(NotFoundException);
      await expect(store.withLocalFile('none.mp3', vi.fn())).rejects.toBeInstanceOf(NotFoundException);
      await expect(store.remove('none.mp3')).resolves.toBeUndefined();
    });
  });

  it('on a local disk, lends the file itself', async () => {
    const disk = createAudioDisk({ ...noR2, UPLOAD_DIR: join(dir, 'uploads') }) as LocalDisk;
    const store = new AudioStore(disk);
    await store.save('a.mp3', await localFile(), BYTES.length);
    const use = vi.fn().mockResolvedValue('done');

    await expect(store.withLocalFile('a.mp3', use)).resolves.toBe('done');
    expect(use).toHaveBeenCalledWith(disk.path('a.mp3'));
    expect(existsSync(disk.path('a.mp3'))).toBe(true);
    await expect(store.withLocalFile('none.mp3', use)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('in R2, signs links to the bucket that work for 12 hours', async () => {
    const store = new AudioStore(createAudioDisk(r2Settings));

    const link = new URL((await store.link('a.mp3')) ?? '');

    expect(store.remote).toBe(true);
    expect(link.host).toContain('acc123.r2.cloudflarestorage.com');
    expect(link.href).toContain('ta-audio');
    expect(link.pathname).toMatch(/\/a\.mp3$/);
    expect(link.searchParams.get('X-Amz-Expires')).toBe(String(12 * 3600));
    expect(link.searchParams.get('X-Amz-Signature')).toBeTruthy();
  });
});

describe('AudioStore with R2 and MP3s still on this machine', () => {
  let dir: string;
  let localCopy: LocalDisk;
  let store: AudioStore;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'audio-copy-'));
    localCopy = createLocalCopyDisk({ ...r2Settings, UPLOAD_DIR: dir })!;
    await writeFile(join(dir, 'old.mp3'), BYTES); // uploaded before the bucket was set up
    store = new AudioStore(createAudioDisk(r2Settings), localCopy);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('plays an MP3 that is still here from here, not from the bucket', async () => {
    await expect(store.link('old.mp3')).resolves.toBeUndefined();
    expect(await store.diskFor('old.mp3')).toBe(localCopy);
    expect(await store.sha256('old.mp3')).toBe(createHash('sha256').update(BYTES).digest('hex'));
    const use = vi.fn().mockResolvedValue('heard');
    await expect(store.withLocalFile('old.mp3', use)).resolves.toBe('heard');
    expect(use).toHaveBeenCalledWith(localCopy.path('old.mp3'));
  });

  it('signs bucket links for the others', async () => {
    const link = await store.link('new.mp3');

    expect(link).toContain('X-Amz-Signature');
    expect(await store.diskFor('new.mp3')).not.toBe(localCopy);
  });

  it('has no copy on this machine without R2', () => {
    expect(createLocalCopyDisk({ ...noR2, UPLOAD_DIR: dir })).toBeNull();
  });
});

describe('createAudioDisk', () => {
  it('uses R2 when the bucket is configured, else UPLOAD_DIR', () => {
    expect(createAudioDisk(r2Settings)).toBeInstanceOf(S3Disk);

    expect(createAudioDisk({ ...noR2, UPLOAD_DIR: join(tmpdir(), 'ta-audio-disk-test') })).toBeInstanceOf(LocalDisk);
  });
});
