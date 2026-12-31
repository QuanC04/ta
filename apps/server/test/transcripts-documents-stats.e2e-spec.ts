import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApplication } from '../src/configure-application.js';
import type { FolderDocument } from '../src/database/schema.js';
import { DocumentsModule } from '../src/modules/documents/documents.module.js';
import { DocumentsRepository } from '../src/modules/documents/documents.repository.js';
import { StatsModule } from '../src/modules/stats/stats.module.js';
import { StatsRepository } from '../src/modules/stats/stats.repository.js';
import { TranscriptsModule } from '../src/modules/transcripts/transcripts.module.js';
import { TranscriptsRepository } from '../src/modules/transcripts/transcripts.repository.js';
import type { SaveTranscript } from '../src/modules/transcripts/transcripts.schemas.js';

/** Only track 1 and folder 1 exist. Mirrors the foreign keys with the error mysql2 raises. */
const missingParent = () => new Error('query failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } });

class FakeTranscripts {
  rows = new Map<number, SaveTranscript & { updatedAt: Date }>();
  async find(trackId: number) {
    const t = this.rows.get(trackId);
    if (!t) return undefined;
    return {
      transcript: { trackId, label: t.label, updatedAt: t.updatedAt },
      lines: t.lines.map((l, position) => ({ id: position + 1, trackId, position, ...l })),
    };
  }
  async summaries() {
    return [...this.rows.entries()].map(([trackId, t]) => ({
      trackId,
      label: t.label,
      lineCount: t.lines.length,
      syncedCount: t.lines.filter((l) => l.startSec !== null).length,
    }));
  }
  async replace(trackId: number, data: SaveTranscript) {
    if (trackId !== 1) throw missingParent();
    this.rows.set(trackId, { ...data, updatedAt: new Date() });
  }
  async delete(trackId: number) {
    return this.rows.delete(trackId);
  }
}

class FakeDocuments {
  rows = new Map<number, FolderDocument>();
  nextId = 1;
  async findByFolder(folderId: number) {
    return [...this.rows.values()].filter((d) => d.folderId === folderId);
  }
  async findById(id: number) {
    return this.rows.get(id);
  }
  async create(values: { folderId: number; fileName: string; content: string }) {
    if (values.folderId !== 1) throw missingParent();
    const row = { id: this.nextId++, createdAt: new Date(), updatedAt: new Date(), ...values };
    this.rows.set(row.id, row);
    return row;
  }
  async updateContent(id: number, content: string) {
    const row = this.rows.get(id);
    if (!row) return false;
    this.rows.set(id, { ...row, content });
    return true;
  }
  async delete(id: number) {
    return this.rows.delete(id);
  }
}

class FakeStats {
  rows = new Map<string, number>();
  async add(day: string, trackId: number, seconds: number) {
    if (trackId !== 1) throw missingParent();
    this.rows.set(day, (this.rows.get(day) ?? 0) + seconds);
  }
  async totalsByDay() {
    return [...this.rows.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, seconds]) => ({ day, seconds }));
  }
  async topTracks() {
    return [];
  }
}

describe('Transcripts, documents and stats (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        TranscriptsModule,
        DocumentsModule,
        StatsModule,
      ],
    })
      .overrideProvider(TranscriptsRepository)
      .useClass(FakeTranscripts)
      .overrideProvider(DocumentsRepository)
      .useClass(FakeDocuments)
      .overrideProvider(StatsRepository)
      .useClass(FakeStats)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApplication(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('saves, reads, summarises and deletes a transcript', async () => {
    const server = app.getHttpServer();
    await request(server).get('/tracks/1/transcript').expect(404);

    const saved = await request(server)
      .put('/tracks/1/transcript')
      .send({ label: 'CD1 Track 3', lines: [{ speaker: 'A', text: '  Hello.  ', startSec: 0.5 }, { text: 'Hi.' }] })
      .expect(200);
    expect(saved.body.lines).toEqual([
      { position: 0, speaker: 'A', text: 'Hello.', startSec: 0.5, endSec: null },
      { position: 1, speaker: null, text: 'Hi.', startSec: null, endSec: null },
    ]);

    const summaries = await request(server).get('/transcripts').expect(200);
    expect(summaries.body).toEqual([{ trackId: 1, label: 'CD1 Track 3', lineCount: 2, syncedCount: 1 }]);

    await request(server).put('/tracks/1/transcript').send({ lines: [{ text: '' }] }).expect(400);
    await request(server).put('/tracks/9/transcript').send({ lines: [] }).expect(404);
    await request(server).delete('/tracks/1/transcript').expect(204);
    await request(server).get('/tracks/1/transcript').expect(404);
  });

  it('stores a folder PDF read-out and its split', async () => {
    const server = app.getHttpServer();
    const content = { pages: [{ page: 2, source: 'ocr', lines: ['CD1 Track 3', 'A Hello.'] }] };

    const created = await request(server)
      .post('/folders/1/documents')
      .send({ fileName: 'IELTS A.pdf', content })
      .expect(201);
    expect(created.body.content).toEqual({ ...content, segments: [] });

    const segments = [{ start: 0, trackId: 1, skip: false, label: 'CD1 Track 3' }];
    const updated = await request(server)
      .put(`/documents/${created.body.id}`)
      .send({ content: { ...content, segments } })
      .expect(200);
    expect(updated.body.content.segments).toEqual(segments);

    const list = await request(server).get('/folders/1/documents').expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).not.toHaveProperty('content');

    await request(server)
      .post('/folders/1/documents')
      .send({ fileName: 'x.pdf', content: { pages: [{ page: 1, source: 'scan', lines: [] }] } })
      .expect(400);
    await request(server).post('/folders/9/documents').send({ fileName: 'x.pdf', content }).expect(404);
    await request(server).delete(`/documents/${created.body.id}`).expect(204);
  });

  it('adds up listening time per day', async () => {
    const server = app.getHttpServer();
    await request(server).post('/stats/listening').send({ trackId: 1, day: '2026-12-13', seconds: 30 }).expect(204);
    await request(server).post('/stats/listening').send({ trackId: 1, day: '2026-12-13', seconds: 15 }).expect(204);
    await request(server).post('/stats/listening').send({ trackId: 1, day: '13/12/2026', seconds: 5 }).expect(400);
    await request(server).post('/stats/listening').send({ trackId: 1, day: '2026-12-13', seconds: 0 }).expect(400);

    const stats = await request(server).get('/stats').query({ today: '2026-12-13' }).expect(200);
    expect(stats.body).toMatchObject({ todaySec: 45, totalSec: 45, currentStreak: 1 });
    await request(server).get('/stats').expect(400);
  });
});
