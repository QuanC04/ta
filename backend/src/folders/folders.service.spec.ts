import { ConflictException, NotFoundException } from '@nestjs/common';
import type { FoldersRepository } from './folders.repository.js';
import { FoldersService } from './folders.service.js';

const created = new Date('2026-12-13T00:00:00Z');

describe('FoldersService', () => {
  let repo: { [K in keyof FoldersRepository]: ReturnType<typeof vi.fn> };
  let service: FoldersService;

  beforeEach(() => {
    repo = { findAll: vi.fn(), findById: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() };
    service = new FoldersService(repo as unknown as FoldersRepository);
  });

  it('creates a folder with an optional level', async () => {
    repo.create.mockResolvedValue({ id: 1, name: 'Cam 18', level: 'B2', createdAt: created });

    const result = await service.create({ name: 'Cam 18', level: 'B2' });

    expect(repo.create).toHaveBeenCalledWith({ name: 'Cam 18', level: 'B2' });
    expect(result).toEqual({ id: 1, name: 'Cam 18', level: 'B2', trackCount: 0, createdAt: created.toISOString() });
  });

  it('answers 409 for a duplicate name', async () => {
    repo.create.mockRejectedValue(new Error('query failed', { cause: { code: 'ER_DUP_ENTRY' } }));

    await expect(service.create({ name: 'Cam 18' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('answers 404 when updating or deleting a missing folder', async () => {
    repo.update.mockResolvedValue(false);
    repo.delete.mockResolvedValue(false);

    await expect(service.update(9, { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(9)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns the updated folder with its track count', async () => {
    repo.update.mockResolvedValue(true);
    repo.findAll.mockResolvedValue([{ id: 2, name: 'A2', level: null, createdAt: created, trackCount: 4 }]);

    await expect(service.update(2, { name: 'A2' })).resolves.toMatchObject({ id: 2, trackCount: 4 });
  });
});
