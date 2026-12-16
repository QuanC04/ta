import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AudioLinks } from '../auth/audio-links.js';
import { AuthSettings } from '../auth/auth-settings.js';
import type { CardRow, VocabRepository } from './vocab.repository.js';
import { NEW_CARDS_PER_DAY, VocabService } from './vocab.service.js';

const created = new Date('2026-12-13T00:00:00Z');
const cardRow = (id: number, extra: Partial<CardRow> = {}): CardRow => ({
  id,
  deckId: 1,
  deckName: 'IELTS',
  word: `word${id}`,
  phonetic: '',
  meaning: '',
  example: '',
  note: '',
  partOfSpeech: '',
  synonyms: '',
  trackId: null,
  clipStartSec: null,
  clipEndSec: null,
  ease: 2.5,
  intervalDays: 0,
  repetitions: 0,
  lapses: 0,
  dueDay: null,
  createdAt: created,
  ...extra,
});
const mysqlError = (code: string) => new Error('query failed', { cause: { code } });

describe('VocabService', () => {
  let repo: { [K in keyof VocabRepository]: ReturnType<typeof vi.fn> };
  let service: VocabService;

  beforeEach(() => {
    repo = {
      deckSummaries: vi.fn(),
      deckExists: vi.fn().mockResolvedValue(true),
      createDeck: vi.fn(),
      updateDeck: vi.fn(),
      deleteDeck: vi.fn(),
      cardsByDeck: vi.fn(),
      cardsByTrack: vi.fn(),
      findCard: vi.fn(),
      createCard: vi.fn(),
      updateCard: vi.fn(),
      deleteCard: vi.fn(),
      dueCards: vi.fn().mockResolvedValue([]),
      newCards: vi.fn().mockResolvedValue([]),
      countDue: vi.fn().mockResolvedValue(0),
      countNew: vi.fn().mockResolvedValue(0),
      introducedToday: vi.fn().mockResolvedValue(0),
      reviewedOn: vi.fn().mockResolvedValue(0),
      applyReview: vi.fn(),
      importCards: vi.fn(),
    };
    // Open backend (no APP_PASSWORD): audio links are the bare route.
    service = new VocabService(repo as unknown as VocabRepository, new AudioLinks(new AuthSettings(new ConfigService({}))));
  });

  it('answers 409 for a duplicate deck name and 404 for a missing track', async () => {
    repo.createDeck.mockRejectedValueOnce(mysqlError('ER_DUP_ENTRY'));
    repo.createDeck.mockRejectedValueOnce(mysqlError('ER_NO_REFERENCED_ROW_2'));

    await expect(service.createDeck({ name: 'IELTS' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.createDeck({ name: 'x', trackId: 9 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates a card with empty optional fields and answers 409 for a word already in the deck', async () => {
    repo.createCard.mockResolvedValueOnce(7);
    repo.findCard.mockResolvedValueOnce(cardRow(7, { word: 'enquire' }));

    await expect(service.createCard({ deckId: 1, word: 'enquire' })).resolves.toMatchObject({ id: 7, dueDay: null });
    expect(repo.createCard).toHaveBeenCalledWith({
      deckId: 1,
      word: 'enquire',
      phonetic: '',
      meaning: '',
      example: '',
      note: '',
      partOfSpeech: '',
      synonyms: '',
      trackId: null,
      clipStartSec: null,
      clipEndSec: null,
    });

    repo.createCard.mockRejectedValueOnce(mysqlError('ER_DUP_ENTRY'));
    await expect(service.createCard({ deckId: 1, word: 'Enquire' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('queues due cards first, then new cards up to what is left of the daily limit', async () => {
    repo.dueCards.mockResolvedValue([cardRow(1, { dueDay: '2026-12-10', repetitions: 2, intervalDays: 6 })]);
    repo.countDue.mockResolvedValue(1);
    repo.countNew.mockResolvedValue(50);
    repo.introducedToday.mockResolvedValue(5);
    repo.reviewedOn.mockResolvedValue(7);
    repo.newCards.mockResolvedValue([cardRow(2)]);

    const queue = await service.reviewQueue({ today: '2026-12-13' });

    expect(repo.newCards).toHaveBeenCalledWith(undefined, NEW_CARDS_PER_DAY - 5);
    expect(repo.reviewedOn).toHaveBeenCalledWith('2026-12-13', undefined);
    expect(queue).toMatchObject({ dueCount: 1, newCount: 1, newTotal: 50, reviewedToday: 7 });
    expect(queue.cards.map((c) => c.id)).toEqual([1, 2]);
    expect(queue.cards[0].preview).toEqual({ again: 0, hard: 7, good: 15, easy: 20 });
  });

  it('shows no new cards once the daily limit is used', async () => {
    repo.introducedToday.mockResolvedValue(NEW_CARDS_PER_DAY + 3);

    await service.reviewQueue({ today: '2026-12-13', deckId: 1 });

    expect(repo.newCards).toHaveBeenCalledWith(1, 0);
  });

  it('answers 404 for the queue of a missing deck', async () => {
    repo.deckExists.mockResolvedValue(false);

    await expect(service.reviewQueue({ today: '2026-12-13', deckId: 9 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('saves the next schedule and the answer when a card is reviewed', async () => {
    repo.findCard.mockResolvedValue(cardRow(3, { repetitions: 1, intervalDays: 1, dueDay: '2026-12-13' }));

    await service.review(3, { rating: 'good', day: '2026-12-13' });

    expect(repo.applyReview).toHaveBeenCalledWith(
      3,
      { ease: 2.5, intervalDays: 6, repetitions: 2, lapses: 0, dueDay: '2026-12-19' },
      { day: '2026-12-13', rating: 3, intervalDays: 6, ease: 2.5 },
    );
  });

  it('keeps a forgotten card due today', async () => {
    repo.findCard.mockResolvedValue(cardRow(3, { repetitions: 3, intervalDays: 15, dueDay: '2026-12-13' }));

    await service.review(3, { rating: 'again', day: '2026-12-13' });

    expect(repo.applyReview.mock.calls[0][1]).toMatchObject({ intervalDays: 0, dueDay: '2026-12-13', lapses: 1 });
    expect(repo.applyReview.mock.calls[0][2]).toMatchObject({ rating: 1 });
  });

  it('answers 404 when reviewing a missing card', async () => {
    repo.findCard.mockResolvedValue(undefined);

    await expect(service.review(9, { rating: 'easy', day: '2026-12-13' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('imports unique words and reports duplicates and invalid rows', async () => {
    repo.importCards.mockResolvedValue(2);

    const result = await service.importCsv(1, 'apple,táo\nApple,táo 2\nbook,sách\nold,đã có\n,không có từ');

    expect(repo.importCards.mock.calls[0][1].map((c: { word: string }) => c.word)).toEqual(['apple', 'book', 'old']);
    expect(result).toEqual({ added: 2, duplicates: 2, invalid: 1 });
  });

  it('refuses a file without cards', async () => {
    await expect(service.importCsv(1, '\n\n')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exports oldest cards first with a download file name', async () => {
    repo.deckSummaries.mockResolvedValue([{ id: 1, name: 'Từ mới', cardCount: 2 }]);
    repo.cardsByDeck.mockResolvedValue([cardRow(2, { word: 'new' }), cardRow(1, { word: 'old' })]);

    const { csv, contentDisposition } = await service.exportCsv(1);

    expect(csv.split('\r\n').slice(1, 3).map((l) => l.split(',')[0])).toEqual(['old', 'new']);
    expect(contentDisposition).toBe(`attachment; filename="Tu moi.csv"; filename*=UTF-8''T%E1%BB%AB%20m%E1%BB%9Bi.csv`);
  });
});
