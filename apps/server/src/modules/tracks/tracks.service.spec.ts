import { BadRequestException, NotFoundException, UnsupportedMediaTypeException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { AudioLinks } from '../auth/audio-links.js';
import { AuthSettings } from '../auth/auth-settings.js';
import type { Track } from '../../database/schema.js';
import type { AudioStore } from '../../shared/storage/audio-store.js';
import type { TracksRepository } from './tracks.repository.js';
import { TracksService } from './tracks.service.js';

/** The disk AudioStore says the MP3 is on, when the API serves it itself. */
const localDisk = { name: 'local disk' };

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 1,
    title: 'Lesson 1',
    originalName: 'lesson-1.mp3',
    fileName: 'abc.mp3',
    sizeBytes: 4,
    sha256: null,
    durationSec: 120,
    positionSec: 0,
    playbackRate: 1,
    folderId: null,
    createdAt: new Date('2026-12-13T00:00:00Z'),
    lastPlayedAt: null,
    ...overrides,
  };
}

const sha256 = (bytes: number[]) => createHash('sha256').update(Uint8Array.from(bytes)).digest('hex');
const MP3 = [0x49, 0x44, 0x33, 0x04];

describe('TracksService', () => {
  let dir: string;
  let repo: {
    [K in keyof TracksRepository]: ReturnType<typeof vi.fn>;
  };
  let audio: {
    [K in 'save' | 'remove' | 'sha256' | 'link' | 'diskFor' | 'withLocalFile']: ReturnType<typeof vi.fn>;
  };
  let service: TracksService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'tracks-'));
    repo = {
      findAll: vi.fn(),
      findBySize: vi.fn().mockResolvedValue([]),
      findById: vi.fn(),
      create: vi.fn(),
      updateProgress: vi.fn(),
      update: vi.fn(),
      setSha256: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
    };
    audio = {
      save: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
      sha256: vi.fn(),
      link: vi.fn().mockResolvedValue(undefined),
      diskFor: vi.fn().mockResolvedValue(localDisk),
      withLocalFile: vi.fn(),
    };
    // Open backend (no APP_PASSWORD): audio links are the bare route.
    service = new TracksService(
      repo as unknown as TracksRepository,
      audio as unknown as AudioStore,
      new AudioLinks(new AuthSettings(new ConfigService({}))),
    );
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** An upload as Multer leaves it on this machine. */
  async function upload(bytes: number[], name = 'x.mp3') {
    const path = join(dir, name);
    await writeFile(path, Uint8Array.from(bytes));
    return { originalname: 'My_Lesson.mp3', filename: name, path, size: bytes.length };
  }

  it('moves the MP3 to the audio disk and stores the track with its hash', async () => {
    const file = await upload(MP3);
    repo.create.mockImplementation(async (values: Partial<Track>) => makeTrack(values));

    const result = await service.create(file);

    expect(audio.save).toHaveBeenCalledWith('x.mp3', file.path, 4);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'My Lesson', fileName: 'x.mp3', sizeBytes: 4, sha256: sha256(MP3) }),
    );
    expect(existsSync(file.path)).toBe(false); // the local copy is gone once it is stored
    expect(result).toMatchObject({ title: 'My Lesson', audioUrl: '/tracks/1/audio' });
    expect(result).not.toHaveProperty('fileName');
    expect(result).not.toHaveProperty('sha256');
  });

  describe('the same MP3 uploaded again', () => {
    function storedTrack(overrides: Partial<Track> = {}) {
      const track = makeTrack({ id: 7, title: 'Lesson 7', fileName: 'old.mp3', sha256: sha256(MP3), ...overrides });
      repo.findBySize.mockResolvedValue([track]);
      return track;
    }

    it('is not stored twice: the track that has it comes back', async () => {
      storedTrack({ folderId: 2 });
      const file = await upload(MP3);

      const result = await service.create(file, { folderId: 3 });

      expect(repo.findBySize).toHaveBeenCalledWith(4);
      expect(audio.save).not.toHaveBeenCalled();
      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.update).not.toHaveBeenCalled(); // it stays in its own folder
      expect(existsSync(file.path)).toBe(false);
      expect(result).toMatchObject({ id: 7, title: 'Lesson 7', folderId: 2, duplicate: true, moved: false });
    });

    it('hashes the stored file of an older track once, and keeps the hash', async () => {
      storedTrack({ sha256: null });
      audio.sha256.mockResolvedValue(sha256(MP3));

      const result = await service.create(await upload(MP3));

      expect(audio.sha256).toHaveBeenCalledWith('old.mp3');
      expect(repo.setSha256).toHaveBeenCalledWith(7, sha256(MP3));
      expect(result).toMatchObject({ id: 7, duplicate: true });
    });

    it('moves a track without a folder into the folder of the upload', async () => {
      storedTrack({ folderId: null });
      repo.update.mockResolvedValue(true);

      const result = await service.create(await upload(MP3), { folderId: 3 });

      expect(repo.update).toHaveBeenCalledWith(7, { folderId: 3 });
      expect(result).toMatchObject({ id: 7, folderId: 3, duplicate: true, moved: true });
    });

    it('stores a different MP3 of the same size', async () => {
      storedTrack();
      repo.create.mockImplementation(async (values: Partial<Track>) => makeTrack({ id: 8, ...values }));

      const result = await service.create(await upload([0x49, 0x44, 0x33, 0x03]));

      expect(audio.save).toHaveBeenCalled();
      expect(result).toMatchObject({ id: 8 });
      expect(result).not.toHaveProperty('duplicate');
    });

    it('is stored when the older track of the same size lost its file', async () => {
      storedTrack({ sha256: null });
      audio.sha256.mockRejectedValue(new NotFoundException('Audio file is missing'));
      repo.create.mockImplementation(async (values: Partial<Track>) => makeTrack({ id: 8, ...values }));

      await expect(service.create(await upload(MP3))).resolves.toMatchObject({ id: 8 });
      expect(repo.setSha256).not.toHaveBeenCalled();
    });
  });

  it('rejects a file that is not an MP3 and deletes it', async () => {
    const file = await upload([0x89, 0x50, 0x4e, 0x47]);

    await expect(service.create(file)).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    expect(existsSync(file.path)).toBe(false);
    expect(audio.save).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('removes the stored MP3 again when the insert fails', async () => {
    const file = await upload([0xff, 0xfb, 0x90, 0x00]);
    repo.create.mockRejectedValue(new Error('db down'));

    await expect(service.create(file)).rejects.toThrow('db down');
    expect(audio.remove).toHaveBeenCalledWith('x.mp3');
    expect(existsSync(file.path)).toBe(false);
  });

  it('stores no track when the audio disk refuses the file', async () => {
    const file = await upload(MP3);
    audio.save.mockRejectedValue(new Error('R2 unreachable'));

    await expect(service.create(file)).rejects.toThrow('R2 unreachable');
    expect(repo.create).not.toHaveBeenCalled();
    expect(existsSync(file.path)).toBe(false);
  });

  it('caps the saved position at the track duration', async () => {
    repo.findById.mockResolvedValue(makeTrack({ durationSec: 60 }));
    repo.updateProgress.mockResolvedValue(true);

    await service.updateProgress(1, { positionSec: 999, playbackRate: 0.8 });

    expect(repo.updateProgress).toHaveBeenCalledWith(1, { positionSec: 60, playbackRate: 0.8 });
  });

  it('answers 404 for a missing track', async () => {
    repo.findById.mockResolvedValue(undefined);

    await expect(service.findOne(9)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateProgress(9, { positionSec: 1 })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(9)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.audioSource(9)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.withAudioFile(9, vi.fn())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes the row and the MP3', async () => {
    repo.findById.mockResolvedValue(makeTrack());
    repo.delete.mockResolvedValue(true);

    await service.remove(1);

    expect(repo.delete).toHaveBeenCalledWith(1);
    expect(audio.remove).toHaveBeenCalledWith('abc.mp3');
  });

  it('still removes the track when its MP3 cannot be deleted', async () => {
    repo.findById.mockResolvedValue(makeTrack());
    repo.delete.mockResolvedValue(true);
    audio.remove.mockRejectedValue(new Error('R2 unreachable'));

    await expect(service.remove(1)).resolves.toBeUndefined();
  });

  it('sends the browser to a signed link when the MP3 is in R2', async () => {
    repo.findById.mockResolvedValue(makeTrack());
    audio.link.mockResolvedValue('https://bucket.example/abc.mp3?X-Amz-Signature=1');

    await expect(service.audioSource(1)).resolves.toEqual({ url: 'https://bucket.example/abc.mp3?X-Amz-Signature=1' });
    await expect(service.audioLink(1)).resolves.toEqual({ url: 'https://bucket.example/abc.mp3?X-Amz-Signature=1' });
    expect(audio.link).toHaveBeenCalledWith('abc.mp3');
  });

  it('serves the MP3 itself when it is on a local disk', async () => {
    repo.findById.mockResolvedValue(makeTrack());

    await expect(service.audioSource(1)).resolves.toEqual({ key: 'abc.mp3', disk: localDisk });
    expect(audio.diskFor).toHaveBeenCalledWith('abc.mp3');
    await expect(service.audioLink(1)).resolves.toEqual({ url: '/tracks/1/audio' });
  });

  it('hands the MP3 to a tool as a local file', async () => {
    repo.findById.mockResolvedValue(makeTrack());
    const use = vi.fn();
    audio.withLocalFile.mockResolvedValue('heard');

    await expect(service.withAudioFile(1, use)).resolves.toBe('heard');
    expect(audio.withLocalFile).toHaveBeenCalledWith('abc.mp3', use, undefined);
  });

  it('renames and moves a track to a folder', async () => {
    repo.update.mockResolvedValue(true);
    repo.findById.mockResolvedValue(makeTrack({ title: 'New', folderId: 3 }));

    const result = await service.update(1, { title: 'New', folderId: 3 });

    expect(repo.update).toHaveBeenCalledWith(1, { title: 'New', folderId: 3 });
    expect(result).toMatchObject({ title: 'New', folderId: 3 });
  });

  it('answers 400 when the folder does not exist', async () => {
    repo.update.mockRejectedValue(new Error('query failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } }));

    await expect(service.update(1, { folderId: 99 })).rejects.toBeInstanceOf(BadRequestException);
  });
});
