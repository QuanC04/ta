import { NotFoundException } from '@nestjs/common';
import type { BookmarksRepository } from './bookmarks.repository.js';
import { BookmarksService } from './bookmarks.service.js';

const created = new Date('2026-12-13T00:00:00Z');
const row = { id: 5, trackId: 1, timeSec: 12.3, note: 'linking sound', createdAt: created };

describe('BookmarksService', () => {
  let repo: { [K in keyof BookmarksRepository]: ReturnType<typeof vi.fn> };
  let service: BookmarksService;

  beforeEach(() => {
    repo = {
      trackExists: vi.fn(),
      findByTrack: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    service = new BookmarksService(repo as unknown as BookmarksRepository);
  });

  it('lists a track bookmarks', async () => {
    repo.findByTrack.mockResolvedValue([row]);

    await expect(service.listForTrack(1)).resolves.toEqual([{ ...row, createdAt: created.toISOString() }]);
    expect(repo.trackExists).not.toHaveBeenCalled();
  });

  it('answers 404 for the bookmarks of a missing track', async () => {
    repo.findByTrack.mockResolvedValue([]);
    repo.trackExists.mockResolvedValue(false);

    await expect(service.listForTrack(9)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates a bookmark with an empty note by default', async () => {
    repo.create.mockResolvedValue({ ...row, note: '' });

    await service.create(1, { timeSec: 12.3 });

    expect(repo.create).toHaveBeenCalledWith({ trackId: 1, timeSec: 12.3, note: '' });
  });

  it('answers 404 when the track is gone (foreign key)', async () => {
    repo.create.mockRejectedValue(new Error('query failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } }));

    await expect(service.create(9, { timeSec: 1 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('answers 404 when updating or deleting a missing bookmark', async () => {
    repo.update.mockResolvedValue(false);
    repo.delete.mockResolvedValue(false);

    await expect(service.update(9, { note: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(9)).rejects.toBeInstanceOf(NotFoundException);
  });
});
