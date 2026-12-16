import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { TranscriptsRepository } from './transcripts.repository.js';
import { TranscriptsService } from './transcripts.service.js';

const updatedAt = new Date('2026-12-13T00:00:00Z');

describe('TranscriptsService', () => {
  let repo: { [K in keyof TranscriptsRepository]: ReturnType<typeof vi.fn> };
  let service: TranscriptsService;

  beforeEach(() => {
    repo = { find: vi.fn(), search: vi.fn(), summaries: vi.fn(), replace: vi.fn(), delete: vi.fn() };
    service = new TranscriptsService(repo as unknown as TranscriptsRepository);
  });

  it('maps rows to a response without database ids', async () => {
    repo.find.mockResolvedValue({
      transcript: { trackId: 1, label: 'CD1 Track 3', updatedAt },
      lines: [{ id: 77, trackId: 1, position: 0, speaker: 'A', text: 'Hello.', startSec: 1, endSec: 2 }],
    });

    await expect(service.get(1)).resolves.toEqual({
      trackId: 1,
      label: 'CD1 Track 3',
      updatedAt: updatedAt.toISOString(),
      lines: [{ position: 0, speaker: 'A', text: 'Hello.', startSec: 1, endSec: 2 }],
    });
  });

  it('searches every transcript, at most 50 lines', async () => {
    const match = { trackId: 2, title: 'Lesson 2', position: 4, speaker: null, text: 'A return ticket, please.', startSec: 12.5 };
    repo.search.mockResolvedValue([match]);

    await expect(service.search('return ticket')).resolves.toEqual([match]);
    expect(repo.search).toHaveBeenCalledWith('return ticket', 50);
  });

  it('answers 404 before a transcript exists', async () => {
    repo.find.mockResolvedValue(undefined);
    await expect(service.get(1)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses a line that ends before it starts', async () => {
    const lines = [{ speaker: null, text: 'x', startSec: 5, endSec: 2 }];
    await expect(service.save(1, { label: null, lines })).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.replace).not.toHaveBeenCalled();
  });

  it('answers 404 when saving for a missing track (foreign key)', async () => {
    repo.replace.mockRejectedValue(new Error('query failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } }));
    await expect(service.save(9, { label: null, lines: [] })).rejects.toBeInstanceOf(NotFoundException);
  });
});
