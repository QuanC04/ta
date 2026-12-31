import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApplication } from '../src/configure-application.js';
import { BookmarksModule } from '../src/modules/bookmarks/bookmarks.module.js';
import { BookmarksRepository } from '../src/modules/bookmarks/bookmarks.repository.js';
import type { Bookmark } from '../src/database/schema.js';
import { WaveformsModule } from '../src/modules/waveforms/waveforms.module.js';
import { WaveformsRepository } from '../src/modules/waveforms/waveforms.repository.js';
import type { SaveWaveform } from '../src/modules/waveforms/waveforms.schemas.js';

/** Only track 1 exists. Mirrors the foreign key with the error mysql2 raises. */
const missingParent = () => new Error('query failed', { cause: { code: 'ER_NO_REFERENCED_ROW_2' } });

class FakeBookmarks {
  rows = new Map<number, Bookmark>();
  nextId = 1;
  async trackExists(trackId: number) {
    return trackId === 1;
  }
  async findByTrack(trackId: number) {
    return [...this.rows.values()].filter((b) => b.trackId === trackId).sort((a, b) => a.timeSec - b.timeSec);
  }
  async findById(id: number) {
    return this.rows.get(id);
  }
  async create(values: { trackId: number; timeSec: number; note: string }) {
    if (values.trackId !== 1) throw missingParent();
    const row = { id: this.nextId++, createdAt: new Date(), ...values };
    this.rows.set(row.id, row);
    return row;
  }
  async update(id: number, changes: Partial<Bookmark>) {
    const row = this.rows.get(id);
    if (!row) return false;
    this.rows.set(id, { ...row, ...changes });
    return true;
  }
  async delete(id: number) {
    return this.rows.delete(id);
  }
}

class FakeWaveforms {
  rows = new Map<number, SaveWaveform>();
  async find(trackId: number) {
    return this.rows.get(trackId);
  }
  async upsert(trackId: number, data: SaveWaveform) {
    if (trackId !== 1) throw missingParent();
    this.rows.set(trackId, data);
  }
}

describe('Bookmarks and waveforms (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), BookmarksModule, WaveformsModule],
    })
      .overrideProvider(BookmarksRepository)
      .useClass(FakeBookmarks)
      .overrideProvider(WaveformsRepository)
      .useClass(FakeWaveforms)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApplication(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('adds, lists in time order, edits and deletes bookmarks', async () => {
    const server = app.getHttpServer();
    await request(server).post('/tracks/1/bookmarks').send({ timeSec: 30, note: 'later' }).expect(201);
    const first = await request(server).post('/tracks/1/bookmarks').send({ timeSec: 4.5 }).expect(201);
    expect(first.body).toMatchObject({ trackId: 1, timeSec: 4.5, note: '' });

    const list = await request(server).get('/tracks/1/bookmarks').expect(200);
    expect(list.body.map((b: Bookmark) => b.timeSec)).toEqual([4.5, 30]);

    const edited = await request(server)
      .patch(`/bookmarks/${first.body.id}`)
      .send({ note: '  "gonna" = going to  ' })
      .expect(200);
    expect(edited.body.note).toBe('"gonna" = going to');

    await request(server).delete(`/bookmarks/${first.body.id}`).expect(204);
    await request(server).delete(`/bookmarks/${first.body.id}`).expect(404);
  });

  it('validates bookmarks and answers 404 for a missing track', async () => {
    const server = app.getHttpServer();
    await request(server).post('/tracks/1/bookmarks').send({ timeSec: -1 }).expect(400);
    await request(server).post('/tracks/1/bookmarks').send({ note: 'no time' }).expect(400);
    await request(server).patch('/bookmarks/1').send({}).expect(400);
    await request(server).post('/tracks/9/bookmarks').send({ timeSec: 1 }).expect(404);
    await request(server).get('/tracks/9/bookmarks').expect(404);
  });

  it('stores a large waveform and returns it', async () => {
    const server = app.getHttpServer();
    await request(server).get('/tracks/1/waveform').expect(404);

    // ~1 hour at 20 points/s: larger than Express's default 100 KB JSON limit.
    const peaks = Buffer.alloc(72_000, 128).toString('base64');
    await request(server).put('/tracks/1/waveform').send({ pointsPerSec: 20, peaks }).expect(200);

    const res = await request(server).get('/tracks/1/waveform').expect(200);
    expect(res.body).toEqual({ pointsPerSec: 20, peaks });
  });

  it('rejects bad waveform data', async () => {
    const server = app.getHttpServer();
    await request(server).put('/tracks/1/waveform').send({ pointsPerSec: 20, peaks: 'not base64!' }).expect(400);
    await request(server).put('/tracks/1/waveform').send({ pointsPerSec: 0, peaks: 'AAAA' }).expect(400);
    await request(server).put('/tracks/9/waveform').send({ pointsPerSec: 20, peaks: 'AAAA' }).expect(404);
  });
});
