import { BadRequestException, NotFoundException, UnsupportedMediaTypeException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Track } from '../db/schema.js';
import type { TracksRepository } from './tracks.repository.js';
import { TracksService } from './tracks.service.js';

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 1,
    title: 'Lesson 1',
    originalName: 'lesson-1.mp3',
    fileName: 'abc.mp3',
    sizeBytes: 4,
    durationSec: 120,
    positionSec: 0,
    playbackRate: 1,
    folderId: null,
    createdAt: new Date('2026-12-13T00:00:00Z'),
    lastPlayedAt: null,
    ...overrides,
  };
}

describe('TracksService', () => {
  let dir: string;
  let repo: {
    [K in keyof TracksRepository]: ReturnType<typeof vi.fn>;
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
      delete: vi.fn(),
    };
    const config = { get: vi.fn().mockReturnValue(dir) } as unknown as ConfigService;
    service = new TracksService(repo as unknown as TracksRepository, config as never);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function upload(bytes: number[], name = 'x.mp3') {
    const path = join(dir, name);
    await writeFile(path, Uint8Array.from(bytes));
    return { originalname: 'My_Lesson.mp3', filename: name, path, size: bytes.length };
  }

  it('stores an MP3 with a title taken from the file name', async () => {
    const file = await upload([0x49, 0x44, 0x33, 0x04]);
    repo.create.mockImplementation(async (values: Partial<Track>) => makeTrack(values));

    const result = await service.create(file);

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'My Lesson', fileName: 'x.mp3', sizeBytes: 4 }),
    );
    expect(result).toMatchObject({ title: 'My Lesson', audioUrl: '/tracks/1/audio' });
    expect(result).not.toHaveProperty('fileName');
  });

  describe('the same MP3 uploaded again', () => {
    const mp3 = [0x49, 0x44, 0x33, 0x04];

    async function storedTrack(overrides: Partial<Track> = {}) {
      await writeFile(join(dir, 'old.mp3'), Uint8Array.from(mp3));
      const track = makeTrack({ id: 7, title: 'Lesson 7', fileName: 'old.mp3', sizeBytes: 4, ...overrides });
      repo.findBySize.mockResolvedValue([track]);
      return track;
    }

    it('is not stored twice: the track that has it comes back', async () => {
      await storedTrack({ folderId: 2 });
      const file = await upload(mp3);

      const result = await service.create(file, { folderId: 3 });

      expect(repo.findBySize).toHaveBeenCalledWith(4);
      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.update).not.toHaveBeenCalled(); // it stays in its own folder
      expect(existsSync(file.path)).toBe(false);
      expect(existsSync(join(dir, 'old.mp3'))).toBe(true);
      expect(result).toMatchObject({ id: 7, title: 'Lesson 7', folderId: 2, duplicate: true, moved: false });
    });

    it('moves a track without a folder into the folder of the upload', async () => {
      await storedTrack({ folderId: null });
      repo.update.mockResolvedValue(true);

      const result = await service.create(await upload(mp3), { folderId: 3 });

      expect(repo.update).toHaveBeenCalledWith(7, { folderId: 3 });
      expect(result).toMatchObject({ id: 7, folderId: 3, duplicate: true, moved: true });
    });

    it('stores a different MP3 of the same size', async () => {
      await storedTrack();
      repo.create.mockImplementation(async (values: Partial<Track>) => makeTrack({ id: 8, ...values }));

      const result = await service.create(await upload([0x49, 0x44, 0x33, 0x03]));

      expect(repo.create).toHaveBeenCalled();
      expect(result).toMatchObject({ id: 8 });
      expect(result).not.toHaveProperty('duplicate');
    });
  });

  it('rejects a file that is not an MP3 and deletes it', async () => {
    const file = await upload([0x89, 0x50, 0x4e, 0x47]);

    await expect(service.create(file)).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    expect(existsSync(file.path)).toBe(false);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('deletes the stored file when the insert fails', async () => {
    const file = await upload([0xff, 0xfb, 0x90, 0x00]);
    repo.create.mockRejectedValue(new Error('db down'));

    await expect(service.create(file)).rejects.toThrow('db down');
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
    await expect(service.audioPath(9)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('removes the row and the file', async () => {
    const file = await upload([0x49, 0x44, 0x33, 0x04], 'abc.mp3');
    repo.findById.mockResolvedValue(makeTrack());
    repo.delete.mockResolvedValue(true);

    await service.remove(1);

    expect(repo.delete).toHaveBeenCalledWith(1);
    expect(existsSync(file.path)).toBe(false);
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

  it('answers 404 when the audio file is gone from disk', async () => {
    repo.findById.mockResolvedValue(makeTrack({ fileName: 'missing.mp3' }));

    await expect(service.audioPath(1)).rejects.toBeInstanceOf(NotFoundException);
  });
});
